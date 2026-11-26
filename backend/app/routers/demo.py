"""
Laboratório de erros (usado na apresentação).

Rotas que SIMULAM falhas do provedor de IA, para demonstrar ao vivo como a
API e o frontend reagem — sem precisar derrubar a internet nem estourar a
cota real do Gemini. Elas passam pelos MESMOS tratadores de erro do resto
da aplicação (app/main.py), então o que a plateia vê é o comportamento real.

Só ficam ativas com DEMO_MODE=true no .env (padrão). Com DEMO_MODE=false,
respondem 404 como qualquer rota inexistente.
"""
import asyncio
from typing import Literal

from fastapi import APIRouter

from ..config import settings
from ..exceptions import (
    NotFoundAppError,
    UpstreamRateLimitError,
    UpstreamTimeoutError,
    UpstreamUnavailableError,
)

router = APIRouter(tags=["demo"])

SimulatedFailure = Literal["timeout", "indisponivel", "rate_limit", "interno"]


@router.post(
    "/demo/simulate/{kind}",
    summary="Simula uma falha do provedor de IA (apenas com DEMO_MODE=true)",
)
async def simulate_failure(kind: SimulatedFailure):
    if not settings.demo_mode:
        raise NotFoundAppError("Rota não encontrada.")

    if kind == "timeout":
        await asyncio.sleep(2)  # dá tempo da plateia ver o "carregando"
        raise UpstreamTimeoutError(
            "A IA demorou demais para responder. Tente novamente em instantes."
        )
    if kind == "indisponivel":
        await asyncio.sleep(1)
        raise UpstreamUnavailableError(
            "O serviço de IA está indisponível ou instável no momento. "
            "Tente novamente em instantes."
        )
    if kind == "rate_limit":
        raise UpstreamRateLimitError(
            "Limite de requisições da API do Gemini foi atingido. "
            "Aguarde alguns segundos e tente novamente."
        )
    # "interno": um erro de programação qualquer, para provar que nem um bug
    # inesperado vaza traceback para o usuário (vira 500 com mensagem legível).
    raise RuntimeError("Falha simulada inesperada")
