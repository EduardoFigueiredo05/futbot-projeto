"""
Contratos de entrada/saída da API (Pydantic). Mantidos deliberadamente
"soltos" aqui — a validação de regras de negócio (tamanho, vazio, etc.)
acontece no router, onde conseguimos controlar o status HTTP e a
mensagem retornada ao usuário.
"""
from typing import Literal, Optional

from pydantic import BaseModel, Field

Role = Literal["user", "assistant"]

# Especialidades do FutBot. Cada modo acrescenta uma instrução extra ao
# prompt de sistema (ver prompts.py -> MODE_INSTRUCTIONS).
Mode = Literal["geral", "tatica", "arbitragem", "historia", "scout", "resenha"]


class ChatMessage(BaseModel):
    role: Role
    content: str


class ChatRequest(BaseModel):
    message: str = Field(..., description="Pergunta do usuário sobre futebol")
    history: list[ChatMessage] = Field(
        default_factory=list,
        description="Histórico da conversa (mensagens anteriores), mais antigo primeiro",
    )
    mode: Mode = Field(
        default="geral",
        description="Especialidade do FutBot: geral, tatica, arbitragem, historia, scout ou resenha",
    )


class KeyPoint(BaseModel):
    title: str
    text: str


class TacticalBoard(BaseModel):
    formation: str = Field(..., description="Formação principal, ex: 4-3-3")
    variant: Optional[str] = Field(None, description="Formação em outra fase do jogo, ex: 3-2-4-1")
    caption: Optional[str] = None


class StructuredInsight(BaseModel):
    topic: Optional[str] = None
    category: Optional[str] = None
    confidence: Optional[str] = None
    follow_up_suggestions: list[str] = Field(default_factory=list)
    headline: Optional[str] = None
    key_points: list[KeyPoint] = Field(default_factory=list)
    commentator_note: Optional[str] = None
    tactical_board: Optional[TacticalBoard] = None


class ChatResponse(BaseModel):
    reply: str
    structured: Optional[StructuredInsight] = None
    model: str
    mode: Mode = "geral"
    parsed_ok: bool
    elapsed_ms: int = 0


class ErrorResponse(BaseModel):
    error: str
    detail: str


class HealthResponse(BaseModel):
    status: str
    model: str
    max_message_length: int
    rate_limit_per_minute: int
    demo_mode: bool
