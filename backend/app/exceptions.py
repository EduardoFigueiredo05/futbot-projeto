"""
Hierarquia de erros da aplicação. Cada exceção carrega o status HTTP e uma
mensagem legível, para nunca deixar o FastAPI "quebrar" com um 500 cru.
"""


class AppError(Exception):
    status_code = 500

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class ValidationAppError(AppError):
    """Input inválido, vazio, malicioso ou grande demais (400)."""

    status_code = 400


class NotFoundAppError(AppError):
    """Recurso/rota não encontrada (404)."""

    status_code = 404


class TooManyRequestsError(AppError):
    """Limite de requisições da nossa própria API atingido (429)."""

    status_code = 429


class UpstreamError(AppError):
    """Erro genérico ao falar com o provedor de IA (502)."""

    status_code = 502


class UpstreamTimeoutError(UpstreamError):
    """A IA demorou demais para responder (504)."""

    status_code = 504


class UpstreamRateLimitError(UpstreamError):
    """A API do Gemini retornou 429 (rate limit do provedor) (429)."""

    status_code = 429


class UpstreamUnavailableError(UpstreamError):
    """A API do Gemini está fora do ar / instável (503)."""

    status_code = 503
