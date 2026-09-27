"""
Rate limiting simples em memória, por IP, aplicado apenas à rota de chat.

Isso é independente do rate limit do PROVEDOR (Gemini) — que é tratado em
gemini_client.py — e demonstra como a própria API se protege de abuso
(muitos cliques/requisições em pouco tempo).

Para produção com múltiplas réplicas, isso deveria virar um contador
compartilhado (ex: Redis); em memória é suficiente para o escopo do projeto.
"""
import time
from collections import defaultdict, deque

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, limit_per_minute: int = 20, protected_prefix: str = "/api/chat"):
        super().__init__(app)
        self.limit = limit_per_minute
        self.window_seconds = 60
        self.protected_prefix = protected_prefix
        self.hits: dict[str, deque] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        if request.url.path.startswith(self.protected_prefix) and request.method == "POST":
            ip = request.client.host if request.client else "unknown"
            now = time.monotonic()
            bucket = self.hits[ip]

            while bucket and now - bucket[0] > self.window_seconds:
                bucket.popleft()

            if len(bucket) >= self.limit:
                return JSONResponse(
                    status_code=429,
                    content={
                        "error": "TooManyRequestsError",
                        "detail": (
                            "Muitas requisições em pouco tempo. "
                            "Aguarde um minuto e tente novamente."
                        ),
                    },
                )

            bucket.append(now)

        return await call_next(request)
