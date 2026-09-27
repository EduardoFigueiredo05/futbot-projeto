"""
Testes da API sem depender da chave real do Gemini: `generate_reply` é
mockado, então estes testes validam contrato HTTP, validação de input e
o mapeamento de erros do provedor para os status codes corretos.

Rodar com: pytest -v (dentro da pasta backend/)
"""
import os
import sys
from unittest.mock import patch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.exceptions import (  # noqa: E402
    UpstreamRateLimitError,
    UpstreamTimeoutError,
    UpstreamUnavailableError,
)

client = TestClient(app)


def test_health_ok():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_root_ok():
    resp = client.get("/")
    assert resp.status_code == 200


def test_unknown_route_returns_404_json():
    resp = client.get("/rota-que-nao-existe")
    assert resp.status_code == 404
    body = resp.json()
    assert "detail" in body


def test_chat_empty_message_returns_400():
    resp = client.post("/api/chat", json={"message": "   "})
    assert resp.status_code == 400
    assert "vazia" in resp.json()["detail"].lower()


def test_chat_missing_field_returns_400():
    resp = client.post("/api/chat", json={})
    assert resp.status_code == 400


def test_chat_message_too_long_returns_400():
    resp = client.post("/api/chat", json={"message": "a" * 5000})
    assert resp.status_code == 400


def test_chat_null_byte_returns_400():
    resp = client.post("/api/chat", json={"message": "oi\x00mundo"})
    assert resp.status_code == 400


def test_chat_history_too_long_returns_400():
    history = [{"role": "user", "content": "oi"} for _ in range(999)]
    resp = client.post("/api/chat", json={"message": "e ai", "history": history})
    assert resp.status_code == 400


@patch("app.routers.chat.generate_reply")
def test_chat_happy_path(mock_generate):
    async def fake_generate(*args, **kwargs):
        return (
            "O impedimento ocorre quando um jogador está mais próximo da linha "
            "de fundo adversária do que a bola e o penúltimo defensor no "
            "momento do passe.",
            {
                "topic": "Regra do impedimento",
                "category": "regra",
                "confidence": "alta",
                "follow_up_suggestions": ["O que é a linha do impedimento?"],
            },
        )

    mock_generate.side_effect = fake_generate

    resp = client.post("/api/chat", json={"message": "O que é impedimento?"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["parsed_ok"] is True
    assert body["structured"]["category"] == "regra"
    assert "impedimento" in body["reply"].lower()


@patch("app.routers.chat.generate_reply")
def test_chat_degrades_gracefully_when_json_missing(mock_generate):
    """Se a IA não seguir o formato JSON, ainda devolvemos a resposta (parsed_ok=False)."""

    async def fake_generate(*args, **kwargs):
        return ("Resposta sem bloco json ao final.", None)

    mock_generate.side_effect = fake_generate

    resp = client.post("/api/chat", json={"message": "Quem inventou o futebol?"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["parsed_ok"] is False
    assert body["structured"] is None


@patch("app.routers.chat.generate_reply")
def test_chat_upstream_rate_limit_returns_429(mock_generate):
    async def raise_rate_limit(*args, **kwargs):
        raise UpstreamRateLimitError("Limite atingido.")

    mock_generate.side_effect = raise_rate_limit

    resp = client.post("/api/chat", json={"message": "Quem inventou o futebol?"})
    assert resp.status_code == 429


@patch("app.routers.chat.generate_reply")
def test_chat_upstream_timeout_returns_504(mock_generate):
    async def raise_timeout(*args, **kwargs):
        raise UpstreamTimeoutError("Demorou demais.")

    mock_generate.side_effect = raise_timeout

    resp = client.post("/api/chat", json={"message": "Explique o VAR"})
    assert resp.status_code == 504


@patch("app.routers.chat.generate_reply")
def test_chat_upstream_unavailable_returns_503(mock_generate):
    async def raise_unavailable(*args, **kwargs):
        raise UpstreamUnavailableError("Fora do ar.")

    mock_generate.side_effect = raise_unavailable

    resp = client.post("/api/chat", json={"message": "Quantos jogadores tem um time?"})
    assert resp.status_code == 503
