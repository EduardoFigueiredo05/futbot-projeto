"""
Contratos de entrada/saída da API (Pydantic). Mantidos deliberadamente
"soltos" aqui — a validação de regras de negócio (tamanho, vazio, etc.)
acontece no router, onde conseguimos controlar o status HTTP e a
mensagem retornada ao usuário.
"""
from typing import Literal, Optional

from pydantic import BaseModel, Field

Role = Literal["user", "assistant"]


class ChatMessage(BaseModel):
    role: Role
    content: str


class ChatRequest(BaseModel):
    message: str = Field(..., description="Pergunta do usuário sobre futebol")
    history: list[ChatMessage] = Field(
        default_factory=list,
        description="Histórico da conversa (mensagens anteriores), mais antigo primeiro",
    )


class StructuredInsight(BaseModel):
    topic: Optional[str] = None
    category: Optional[str] = None
    confidence: Optional[str] = None
    follow_up_suggestions: list[str] = Field(default_factory=list)


class ChatResponse(BaseModel):
    reply: str
    structured: Optional[StructuredInsight] = None
    model: str
    parsed_ok: bool


class ErrorResponse(BaseModel):
    error: str
    detail: str


class HealthResponse(BaseModel):
    status: str
    model: str
