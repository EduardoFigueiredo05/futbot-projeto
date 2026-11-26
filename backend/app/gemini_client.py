"""
Encapsula toda a comunicação com a API do Gemini:
- criação do client autenticado via variável de ambiente
- montagem do histórico de conversa em `Content`s
- chamada com timeout explícito, pedindo resposta em JSON
- mapeamento de erros do provedor (rate limit, indisponibilidade, etc.)
  para as exceções da aplicação (app/exceptions.py)
- parsing + validação/normalização do JSON gerado pela IA
"""
import asyncio
import json
import logging
import re
from typing import Any, Optional

from google import genai
from google.genai import errors, types

from .config import settings
from .exceptions import UpstreamError, UpstreamRateLimitError, UpstreamTimeoutError, UpstreamUnavailableError
from .prompts import build_system_instruction
from .schemas import ChatMessage

logger = logging.getLogger("futbot.gemini")

_JSON_BLOCK_RE = re.compile(r"```(?:json)?\s*(\{.*\})\s*```", re.DOTALL | re.IGNORECASE)
_FORMATION_RE = re.compile(r"^\d(?:-\d){2,4}$")

CATEGORIES = {"regra", "historia", "tatica", "curiosidade", "jogador", "time", "fora_de_escopo"}
CONFIDENCES = {"alta", "media", "baixa"}

_client: Optional[genai.Client] = None


def get_client() -> genai.Client:
    """Cria (uma única vez) o client do Gemini autenticado pela API key."""
    global _client
    if _client is None:
        if not settings.gemini_api_key:
            raise UpstreamError(
                "GEMINI_API_KEY não configurada no servidor. Defina a variável "
                "de ambiente antes de iniciar a API."
            )
        _client = genai.Client(
            api_key=settings.gemini_api_key,
            http_options=types.HttpOptions(timeout=settings.gemini_timeout_ms),
        )
    return _client


def _to_contents(history: list[ChatMessage], message: str) -> list[types.Content]:
    contents: list[types.Content] = []
    for turn in history:
        role = "model" if turn.role == "assistant" else "user"
        contents.append(types.Content(role=role, parts=[types.Part(text=turn.content)]))
    contents.append(types.Content(role="user", parts=[types.Part(text=message)]))
    return contents


# ---------------------------------------------------------------------------
# Parsing e normalização da resposta da IA
# ---------------------------------------------------------------------------

def _load_json(text: str) -> Optional[dict]:
    """
    Tenta extrair um objeto JSON da resposta, do jeito mais estrito ao mais
    tolerante: (1) o texto inteiro é JSON; (2) JSON dentro de um bloco de
    código; (3) o trecho entre a primeira "{" e a última "}".
    """
    candidates = [text.strip()]
    block = _JSON_BLOCK_RE.search(text)
    if block:
        candidates.append(block.group(1))
    start, end = text.find("{"), text.rfind("}")
    if start != -1 and end > start:
        candidates.append(text[start : end + 1])

    for candidate in candidates:
        try:
            data = json.loads(candidate)
        except (json.JSONDecodeError, TypeError):
            continue
        if isinstance(data, dict):
            return data
    return None


def _clean_str(value: Any, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    return value.strip()[:limit]


def _valid_formation(value: Any) -> Optional[str]:
    """Aceita só formações tipo "4-3-3" com 10 jogadores de linha."""
    if not isinstance(value, str):
        return None
    value = value.strip().replace(" ", "")
    if not _FORMATION_RE.match(value):
        return None
    if sum(int(n) for n in value.split("-")) != 10:
        return None
    return value


def normalize_structured(data: dict) -> tuple[str, dict]:
    """
    Valida o JSON da IA campo a campo. O que vier fora do contrato é
    descartado (ex: formação que não soma 10 jogadores, categoria
    inventada), em vez de ir quebrado para a tela.
    Retorna (texto_principal, dados_estruturados).
    """
    answer = _clean_str(data.get("answer"), 4000)

    key_points = []
    raw_points = data.get("key_points")
    if isinstance(raw_points, list):
        for item in raw_points[:3]:
            if isinstance(item, dict):
                title = _clean_str(item.get("title"), 80)
                text = _clean_str(item.get("text"), 400)
                if title and text:
                    key_points.append({"title": title, "text": text})

    board = None
    raw_board = data.get("tactical_board")
    if isinstance(raw_board, dict):
        formation = _valid_formation(raw_board.get("formation"))
        if formation:
            variant = _valid_formation(raw_board.get("variant"))
            board = {
                "formation": formation,
                "variant": variant if variant and variant != formation else None,
                "caption": _clean_str(raw_board.get("caption"), 200) or None,
            }

    category = _clean_str(data.get("category"), 40).lower()
    confidence = _clean_str(data.get("confidence"), 10).lower().replace("é", "e")

    suggestions = []
    raw_suggestions = data.get("follow_up_suggestions")
    if isinstance(raw_suggestions, list):
        suggestions = [s.strip()[:140] for s in raw_suggestions if isinstance(s, str) and s.strip()][:3]

    structured = {
        "headline": _clean_str(data.get("headline"), 140) or None,
        "key_points": key_points,
        "commentator_note": _clean_str(data.get("commentator_note"), 500) or None,
        "tactical_board": board,
        "topic": _clean_str(data.get("topic"), 80) or None,
        "category": category if category in CATEGORIES else None,
        "confidence": confidence if confidence in CONFIDENCES else None,
        "follow_up_suggestions": suggestions,
    }
    return answer, structured


def parse_ai_response(text: str) -> tuple[str, Optional[dict]]:
    """
    Converte o texto gerado pela IA em (resposta, dados_estruturados).
    Se a IA não seguir o formato, degradamos com elegância: o texto vai
    inteiro para o usuário e `structured=None` (parsed_ok=False na API).
    """
    data = _load_json(text)
    if data is None:
        logger.warning("Resposta da IA não veio em JSON; devolvendo texto puro.")
        return text.strip(), None

    answer, structured = normalize_structured(data)
    if not answer:
        logger.warning("JSON da IA sem o campo 'answer'; devolvendo texto puro.")
        return text.strip(), None
    return answer, structured


# Mantido para compatibilidade com a versão anterior (texto + bloco json).
def _extract_json_block(text: str) -> tuple[str, Optional[dict]]:
    return parse_ai_response(text)


# ---------------------------------------------------------------------------
# Chamada ao Gemini
# ---------------------------------------------------------------------------

async def generate_reply(
    history: list[ChatMessage], message: str, mode: str = "geral"
) -> tuple[str, Optional[dict]]:
    """
    Chama o Gemini com o histórico + a nova mensagem, aplicando timeout e
    convertendo erros do provedor em exceções de domínio da aplicação.
    """
    client = get_client()
    contents = _to_contents(history, message)

    config = types.GenerateContentConfig(
        system_instruction=build_system_instruction(mode),
        temperature=0.6,
        max_output_tokens=2048,
        # Pede ao Gemini que responda em JSON puro (sem texto em volta).
        response_mime_type="application/json",
    )

    try:
        response = await asyncio.wait_for(
            asyncio.to_thread(
                client.models.generate_content,
                model=settings.gemini_model,
                contents=contents,
                config=config,
            ),
            timeout=settings.gemini_timeout_ms / 1000,
        )
    except asyncio.TimeoutError as exc:
        raise UpstreamTimeoutError(
            "A IA demorou demais para responder. Tente novamente em instantes."
        ) from exc
    except errors.ClientError as exc:
        if exc.code == 429:
            raise UpstreamRateLimitError(
                "Limite de requisições da API do Gemini foi atingido. "
                "Aguarde alguns segundos e tente novamente."
            ) from exc
        raise UpstreamError(
            f"O Gemini rejeitou a requisição (código {exc.code}): {exc.message}"
        ) from exc
    except errors.ServerError as exc:
        raise UpstreamUnavailableError(
            "O serviço de IA está indisponível ou instável no momento. "
            "Tente novamente em instantes."
        ) from exc
    except errors.APIError as exc:
        raise UpstreamError(f"Erro inesperado na API do Gemini: {exc.message}") from exc

    text = (response.text or "").strip()
    if not text:
        raise UpstreamError("A IA retornou uma resposta vazia.")

    return parse_ai_response(text)
