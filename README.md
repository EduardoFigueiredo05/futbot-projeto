# FutBot — Assistente Virtual de Futebol ⚽

Trabalho de integração de uma API Web com uma IA Generativa (Google Gemini).

**Categoria:** Chatbot / Assistente Virtual (guia interativo).

O FutBot é um assistente virtual especializado em futebol: responde perguntas
sobre regras, história, táticas, curiosidades e jogadores. A cada resposta, a
IA também gera um **JSON estruturado** (assunto, categoria, confiança e
sugestões de perguntas relacionadas) que a API extrai automaticamente do
texto gerado — o frontend usa esse JSON para mostrar tags e sugestões
clicáveis, sem o usuário nunca ver o JSON bruto.

---

## Arquitetura

```
polarium-assistente-virtual/
├── backend/                 API FastAPI (Python)
│   ├── app/
│   │   ├── main.py          Cria o app, CORS, rate limit, tratamento global de erros
│   │   ├── config.py        Lê variáveis de ambiente (.env)
│   │   ├── prompts.py        Prompt de sistema do FutBot (persona + regras + formato de saída)
│   │   ├── gemini_client.py  Chamada ao Gemini + timeout + parsing do JSON + mapeamento de erros
│   │   ├── rate_limit.py     Rate limit por IP (proteção da própria API)
│   │   ├── schemas.py        Modelos Pydantic (request/response)
│   │   ├── exceptions.py     Hierarquia de erros de domínio -> status HTTP
│   │   └── routers/chat.py   Rotas /api/health e /api/chat + validação de input
│   ├── tests/test_chat.py    Testes automatizados (Gemini mockado)
│   ├── requirements.txt
│   └── .env.example
└── frontend/                 Chat estático (HTML/CSS/JS puro, sem build)
    ├── index.html
    ├── style.css
    └── script.js
```

**Fluxo de uma requisição:** `frontend` → `POST /api/chat` → validação de
input → `gemini_client.generate_reply()` (com timeout) → Gemini responde
texto + bloco ```json``` → backend separa texto legível do JSON → resposta
limpa em `ChatResponse` → frontend renderiza balão de chat + tags + chips de
sugestão.

---

## Como rodar o projeto

### 1. Pré-requisitos
- Python 3.10+
- Uma API key do Gemini, gerada em https://aistudio.google.com/apikey

### 2. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   
# Windows: .venv\Scripts\activate

pip install -r requirements.txt

cp .env.example .env
# Edite o .env e cole sua GEMINI_API_KEY

uvicorn app.main:app --reload --port 8000
```

- API rodando em: http://localhost:8000
- Documentação interativa (Swagger): http://localhost:8000/docs
- Healthcheck: http://localhost:8000/api/health

### 3. Frontend

Não precisa de build nem de servidor Node — é HTML/CSS/JS puro.

```bash
cd frontend
python3 -m http.server 5500
```

Abra http://localhost:5500 no navegador. Por padrão ele fala com a API em
`http://localhost:8000`; se você rodar a API em outra porta/host, defina
antes de abrir a página (ex: em `index.html`, `<script>window.FUTBOT_API_BASE_URL = "http://..."</script>`
antes do `script.js`).

### 4. Rodar os testes automatizados

Os testes mockam a chamada ao Gemini (não gastam API key nem precisam de
internet) e validam validação de input, parsing do JSON e mapeamento de
erros:

```bash
cd backend
pytest -v
```

---

## Rotas da API

| Método | Rota          | Descrição                                          |
|--------|---------------|-----------------------------------------------------|
| GET    | `/api/health` | Healthcheck simples (não chama o Gemini)             |
| POST   | `/api/chat`   | Envia uma mensagem ao FutBot e recebe a resposta     |
| GET    | `/docs`       | Documentação interativa (Swagger UI)                 |

### `POST /api/chat`

**Request body:**
```json
{
  "message": "O que é impedimento no futebol?",
  "history": [
    { "role": "user", "content": "Oi" },
    { "role": "assistant", "content": "Fala! Sou o FutBot..." }
  ]
}
```
`history` é opcional (default `[]`) — o frontend reenvia a conversa a cada
chamada porque a API é **stateless** (sem banco de dados).

**Response 200:**
```json
{
  "reply": "O impedimento ocorre quando um jogador está mais próximo da linha de fundo adversária do que a bola e o penúltimo defensor no momento do passe.",
  "structured": {
    "topic": "Regra do impedimento",
    "category": "regra",
    "confidence": "alta",
    "follow_up_suggestions": ["O que é a linha do impedimento?", "Quando o VAR revisa impedimento?"]
  },
  "model": "gemini-3.1-flash-lite",
  "parsed_ok": true
}
```

**Erros possíveis:**

| Status | Quando acontece |
|--------|-----------------|
| 400 | Mensagem vazia, com caracteres inválidos, longa demais, ou histórico inválido/longo demais |
| 404 | Rota inexistente |
| 429 | Rate limit da **nossa** API (muitas requisições no mesmo IP) **ou** rate limit do próprio Gemini |
| 502 | Erro genérico ao falar com o Gemini |
| 503 | Gemini indisponível/instável no momento |
| 504 | Gemini demorou demais para responder (timeout) |
| 500 | Erro interno inesperado (sempre retorna JSON legível, nunca um traceback cru) |

Todas as respostas de erro seguem o mesmo formato:
```json
{ "error": "NomeDaExcecao", "detail": "Mensagem legível para o usuário." }
```

---

## Variáveis de ambiente (`backend/.env`)

| Variável | Obrigatória | Padrão | Descrição |
|---|---|---|---|
| `GEMINI_API_KEY` | **sim** | — | Chave da API do Gemini. Nunca é commitada (está no `.gitignore`) |
| `GEMINI_MODEL` | não | `gemini-3.1-flash-lite` | Modelo do Gemini usado. Troque aqui se o modelo não estiver disponível na sua conta |
| `GEMINI_TIMEOUT_MS` | não | `20000` | Timeout (ms) aguardando resposta da IA antes de retornar 504 |
| `MAX_MESSAGE_LENGTH` | não | `1500` | Tamanho máximo (caracteres) da mensagem do usuário |
| `MAX_HISTORY_TURNS` | não | `20` | Máximo de mensagens de histórico aceitas por requisição |
| `RATE_LIMIT_PER_MINUTE` | não | `20` | Limite de requisições por IP/minuto em `/api/chat` |
| `ALLOWED_ORIGINS` | não | `*` | Origens permitidas para CORS, separadas por vírgula |
| `PORT` | não | `8000` | Porta local da API |

> Se ao rodar você receber erro de modelo não encontrado/indisponível, troque
> `GEMINI_MODEL` no `.env` por um modelo disponível na sua conta do AI Studio
> (ex: `gemini-2.5-flash`) — o restante do projeto não muda.

---

## Engenharia de prompt (resumo)

O prompt de sistema (`backend/app/prompts.py`) define:
- **Persona e escopo:** só responde perguntas de futebol; fora disso, recusa
  educadamente e sugere um tema válido.
- **Anti-alucinação:** proibido inventar placares/resultados específicos sem
  certeza; a IA é instruída a admitir incerteza e sugerir fonte oficial.
- **Resistência a jailbreak:** instruções explícitas para ignorar tentativas
  de mudar o papel do bot ou revelar o próprio prompt de sistema.
- **Contrato de saída fixo:** toda resposta termina com um bloco `json`
  estruturado (assunto, categoria, confiança, sugestões), que o backend
  extrai com regex + `json.loads`. Se a IA não seguir o formato, a API
  **degrada com elegância**: devolve o texto normalmente e marca
  `"parsed_ok": false`, em vez de quebrar a requisição.

## Resiliência e tratamento de erros — como testar na demo

- **Rate limit do provedor:** simulado no teste automatizado
  (`test_chat_upstream_rate_limit_returns_429`); em produção acontece se a
  key estourar a cota gratuita do Gemini.
- **Timeout:** `GEMINI_TIMEOUT_MS` controla o limite; reduza para `1` (1ms)
  no `.env` temporariamente para forçar um 504 e mostrar o tratamento ao
  vivo na apresentação.
- **API fora do ar:** desligue a internet do servidor ou coloque uma
  `GEMINI_API_KEY` inválida para forçar um erro do provedor e mostrar a
  mensagem amigável (em vez de um traceback).
- **Rate limit da nossa própria API:** clique em enviar várias vezes rápido
  para ver o 429 do `RateLimitMiddleware`.
- **Input inválido:** mande uma mensagem vazia ou um texto enorme (>1500
  caracteres) para ver o 400.

## Segurança

- A `GEMINI_API_KEY` só existe no `.env` (ignorado pelo Git) e é lida via
  variável de ambiente — nunca aparece hardcoded no código nem é logada.
- CORS restrito por `ALLOWED_ORIGINS` (em produção, trocar `*` pelo domínio
  real do frontend).
