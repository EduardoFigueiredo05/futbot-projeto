"""
Rotas da API:
  GET  /api/health  -> healthcheck simples (sem tocar no Gemini)
  POST /api/chat    -> conversa com o FutBot

Toda validação de regra de negócio (mensagem vazia, grande demais,
histórico grande demais, caracteres inválidos) acontece aqui, ANTES de
gastar uma chamada de IA — e sempre com uma exceção de domínio que vira
um JSON de erro legível (ver app/exceptions.py e app/main.py).
"""
import time

from fastapi import APIRouter

from ..config import settings
from ..exceptions import ValidationAppError
from ..gemini_client import generate_reply
from ..schemas import ChatRequest, ChatResponse, HealthResponse, StructuredInsight

router = APIRouter(tags=["chat"])


@router.get("/health", response_model=HealthResponse, summary="Healthcheck da API")
async def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        model=settings.gemini_model,
        max_message_length=settings.max_message_length,
        rate_limit_per_minute=settings.rate_limit_per_minute,
        demo_mode=settings.demo_mode,
    )


@router.post(
    "/chat",
    response_model=ChatResponse,
    summary="Envia uma mensagem ao FutBot e recebe a resposta da IA",
    responses={
        400: {"description": "Mensagem/histórico inválido"},
        429: {"description": "Rate limit (nosso ou do provedor de IA)"},
        502: {"description": "Erro genérico ao falar com o Gemini"},
        503: {"description": "Gemini indisponível no momento"},
        504: {"description": "Gemini demorou demais para responder"},
    },
)
async def chat(payload: ChatRequest) -> ChatResponse:
    raw_message = payload.message
    message = raw_message.strip()

    # --- Validação de input (bloqueia vazio, malicioso ou grande demais) ---
    if not message:
        raise ValidationAppError("A mensagem não pode ser vazia.")

    if "\x00" in raw_message:
        raise ValidationAppError("A mensagem contém caracteres não permitidos.")

    if len(message) > settings.max_message_length:
        raise ValidationAppError(
            f"Mensagem muito longa ({len(message)} caracteres). "
            f"O limite é {settings.max_message_length} caracteres."
        )

    if len(payload.history) > settings.max_history_turns:
        raise ValidationAppError(
            f"Histórico de conversa muito longo. Envie no máximo "
            f"{settings.max_history_turns} mensagens de contexto."
        )

    for turn in payload.history:
        if not turn.content or not turn.content.strip():
            raise ValidationAppError("O histórico contém uma mensagem vazia.")
        if len(turn.content) > settings.max_message_length:
            raise ValidationAppError(
                "Uma das mensagens do histórico excede o tamanho máximo permitido."
            )

    # --- Chamada à IA (erros de rede/provedor viram exceções de domínio) ---
    started = time.perf_counter()
    reply_text, structured = await generate_reply(payload.history, message, payload.mode)
    elapsed_ms = int((time.perf_counter() - started) * 1000)

    return ChatResponse(
        reply=reply_text,
        structured=StructuredInsight(**structured) if structured else None,
        model=settings.gemini_model,
        mode=payload.mode,
        parsed_ok=structured is not None,
        elapsed_ms=elapsed_ms,
    )
