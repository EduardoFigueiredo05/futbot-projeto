"""
Carrega e centraliza as configurações da aplicação a partir de variáveis
de ambiente (.env). Nenhuma chave de API fica hardcoded no código-fonte.
"""
import os
from dataclasses import dataclass, field

from dotenv import load_dotenv

load_dotenv()


def _env_bool(name: str, default: str) -> bool:
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes", "sim", "on"}


def _split_origins(raw: str) -> list[str]:
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite")
    gemini_timeout_ms: int = int(os.getenv("GEMINI_TIMEOUT_MS", "20000"))
    max_message_length: int = int(os.getenv("MAX_MESSAGE_LENGTH", "1500"))
    max_history_turns: int = int(os.getenv("MAX_HISTORY_TURNS", "20"))
    rate_limit_per_minute: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "20"))
    allowed_origins: list[str] = field(
        default_factory=lambda: _split_origins(os.getenv("ALLOWED_ORIGINS", "*"))
    )
    port: int = int(os.getenv("PORT", "8000"))
    # Liga as rotas /api/demo/* (laboratório de erros usado na apresentação).
    demo_mode: bool = _env_bool("DEMO_MODE", "true")


settings = Settings()
