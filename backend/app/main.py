"""
Ponto de entrada da API FastAPI: monta middlewares (CORS + rate limit),
registra as rotas e centraliza o tratamento de erros para que NENHUM erro
vaze como um 500 cru sem mensagem legível.
"""
import logging
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import settings
from .exceptions import AppError
from .rate_limit import RateLimitMiddleware
from .routers import chat, demo

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("futbot")

app = FastAPI(
    title="FutBot API",
    description=(
        "API de assistente virtual especialista em futebol, integrada ao "
        "Google Gemini. Trabalho de Integração de IA Generativa."
    ),
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(RateLimitMiddleware, limit_per_minute=settings.rate_limit_per_minute)

app.include_router(chat.router, prefix="/api")
app.include_router(demo.router, prefix="/api")

# Pasta do frontend (futbot-projeto/frontend), servida pela própria API em "/".
FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend"


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    if exc.status_code >= 500:
        logger.error("%s: %s", exc.__class__.__name__, exc.message)
    else:
        logger.info("%s: %s", exc.__class__.__name__, exc.message)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.__class__.__name__, "detail": exc.message},
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Transforma o 422 padrão do FastAPI em um 400 com mensagem legível."""
    errors = exc.errors()
    first = errors[0] if errors else {}
    loc = ".".join(str(part) for part in first.get("loc", []) if part != "body")
    msg = first.get("msg", "Requisição inválida.")
    detail = f"{loc}: {msg}" if loc else msg
    return JSONResponse(status_code=400, content={"error": "ValidationError", "detail": detail})


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    """Garante que 404 (rota inexistente) e afins sempre voltem em JSON legível."""
    detail = exc.detail if isinstance(exc.detail, str) else "Recurso não encontrado."
    return JSONResponse(status_code=exc.status_code, content={"error": "HTTPError", "detail": detail})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Rede de segurança final: nunca deixamos um traceback cru ir para o cliente."""
    logger.exception("Erro não tratado em %s", request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "error": "InternalServerError",
            "detail": "Ocorreu um erro interno inesperado. Tente novamente em instantes.",
        },
    )


@app.get("/api", tags=["meta"], summary="Informações básicas da API")
async def api_info():
    return {"service": "FutBot API", "version": app.version, "docs": "/docs", "health": "/api/health"}


# O frontend é montado POR ÚLTIMO, para que as rotas /api e /docs tenham
# prioridade. Assim um único comando (uvicorn) sobe API + interface:
# basta abrir http://localhost:8000
if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
else:  # pragma: no cover - só acontece se a pasta frontend for removida
    @app.get("/", tags=["meta"])
    async def root():
        return {"service": "FutBot API", "docs": "/docs", "health": "/api/health"}
