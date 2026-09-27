"""
Encapsula toda a comunicação com a API do Gemini:
- criação do client autenticado via variável de ambiente
- montagem do histórico de conversa em `Content`s
- chamada com timeout explícito
- mapeamento de erros do provedor (rate limit, indisponibilidade, etc.)
  para as exceções da aplicação (app/exceptions.py)
- extração do bloco JSON estruturado ao final da resposta
"""
import asyncio
import json
import logging
import re
from typing import Optional

from google import genai
from google.genai import errors, types

from .config import settings
from .exceptions import UpstreamError, UpstreamRateLimitError, UpstreamTimeoutError, UpstreamUnavailableError
from .prompts import SYSTEM_INSTRUCTION
from .schemas import ChatMessage

logger = logging.getLogger("futbot.gemini")

_JSON_BLOCK_RE = re.compile(r"```json\s*(\{.*?\})\s*```", re.DOTALL | re.IGNORECASE)
_JSON_FALLBACK_RE = re.compile(r"(\{[^{}]*\"topic\"[^{}]*\})", re.DOTALL)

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


def _extract_json_block(text: str) -> tuple[str, Optional[dict]]:
    """
    Separa o texto legível do bloco ```json ... ``` que o prompt exige ao
    final da resposta. Se o parsing falhar (a IA não seguiu o formato à
    risca), degradamos com elegância: devolvemos o texto inteiro para o
    usuário e `structured=None`, em vez de quebrar a requisição.
    """
    match = _JSON_BLOCK_RE.search(text)
    if not match:
        match = _JSON_FALLBACK_RE.search(text)

    if not match:
        return text.strip(), None

    raw_json = match.group(1)
    visible_text = (text[: match.start()] + text[match.end():]).strip()

    try:
        data = json.loads(raw_json)
        return visible_text or text.strip(), data
    except json.JSONDecodeError:
        logger.warning("Não foi possível parsear o bloco JSON retornado pela IA: %r", raw_json)
        return text.strip(), None


async def generate_reply(history: list[ChatMessage], message: str) -> tuple[str, Optional[dict]]:
    """
    Chama o Gemini com o histórico + a nova mensagem, aplicando timeout e
    convertendo erros do provedor em exceções de domínio da aplicação.
    """
    client = get_client()
    contents = _to_contents(history, message)

    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_INSTRUCTION,
        temperature=0.6,
        max_output_tokens=700,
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

    return _extract_json_block(text)
