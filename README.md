# FutBot — AI Football Analyst ⚽

Trabalho de integração de uma API Web com uma IA Generativa (Google Gemini).

**Categoria:** Chatbot / Assistente Virtual (guia interativo).

O FutBot é um comentarista virtual de futebol: responde sobre regras, táticas,
história das Copas, perfis de jogadores e curiosidades. A IA responde em
**JSON estruturado** (manchete, explicação, pontos-chave, prancheta tática,
nota do comentarista, categoria, confiança e sugestões). A API **valida e
normaliza** esse JSON antes de devolvê-lo, e o frontend transforma cada campo
em um bloco visual — inclusive uma prancheta que desenha e anima a formação
tática citada pela IA.

---

## Como rodar (um comando só)

### Pré-requisitos
- Python 3.10+
- Uma API key do Gemini: https://aistudio.google.com/apikey

### Passo a passo (Windows / PowerShell)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

copy .env.example .env      # só na primeira vez; depois cole sua GEMINI_API_KEY no .env

uvicorn app.main:app --reload --port 8000
```

Mac/Linux: `python3 -m venv .venv`, `source .venv/bin/activate` e `cp .env.example .env`.

Depois abra **http://localhost:8000** — a própria API serve a interface.

| Endereço | O que é |
|---|---|
| http://localhost:8000 | Interface do FutBot |
| http://localhost:8000/docs | Documentação interativa (Swagger) |
| http://localhost:8000/api/health | Healthcheck |

> Ainda funciona servir o frontend separado (`cd frontend` e
> `python -m http.server 5500`, abrindo http://localhost:5500); ele detecta a
> porta e aponta para a API em `localhost:8000`.

### Testes automatizados

```bash
cd backend
pytest -v
```

Os testes mockam o Gemini (não gastam a chave) e cobrem validação de input,
especialidades, parsing/normalização do JSON da IA, laboratório de erros e o
mapeamento de cada falha para o status HTTP correto.

---

## Hospedagem gratuita (Render)

A aplicação inteira (API + interface) roda como **um único serviço web**, então
basta hospedar o backend: ele já serve o frontend em `/`.

1. Faça commit e push de tudo para o GitHub (o `.env` fica de fora pelo `.gitignore`).
2. Crie uma conta em https://render.com (login com o GitHub, sem cartão).
3. **New → Blueprint** e escolha este repositório. O Render lê o `render.yaml`.
4. Quando pedir, cole a sua **GEMINI_API_KEY** e confirme.
5. Aguarde o build (alguns minutos). O endereço fica no formato
   `https://futbot-xxxx.onrender.com`.

O que já está configurado no `render.yaml`:
- build `pip install -r backend/requirements.txt` e start com `uvicorn`;
- `--proxy-headers`, para o rate limit enxergar o IP real de cada usuário;
- healthcheck em `/api/health`;
- deploy automático a cada push na branch principal.

**Limite do plano gratuito:** o serviço "dorme" após 15 minutos sem acesso e leva
cerca de 1 minuto para acordar na primeira visita. Em dia de apresentação, abra o
link alguns minutos antes. Tenha o modo local (`uvicorn` no seu PC) como plano B.

**Segurança:** a chave fica só nas variáveis de ambiente do Render. Use uma chave
de um projeto do Google AI Studio **sem faturamento ativo**: se alguém abusar do
site público, a cota gratuita acaba, mas não gera cobrança.

---

## Arquitetura

```
futbot-projeto/
├── backend/
│   ├── app/
│   │   ├── main.py           App FastAPI: CORS, rate limit, tratadores de erro, serve o frontend em "/"
│   │   ├── config.py         Lê o .env (chave, modelo, limites, DEMO_MODE)
│   │   ├── prompts.py        Prompt base + instrução de cada especialidade + contrato JSON
│   │   ├── gemini_client.py  Chamada ao Gemini (JSON mode + timeout), parsing e normalização
│   │   ├── rate_limit.py     Rate limit por IP na rota de chat
│   │   ├── schemas.py        Modelos Pydantic de entrada/saída
│   │   ├── exceptions.py     Erros de domínio → status HTTP
│   │   └── routers/
│   │       ├── chat.py       /api/health e /api/chat (validação de input)
│   │       └── demo.py       /api/demo/simulate/{tipo} (laboratório de erros)
│   ├── tests/test_chat.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/                 HTML/CSS/JS puro, sem build
    ├── index.html
    ├── style.css
    ├── script.js             Controlador da interface
    └── js/
        ├── api.js            Chamadas HTTP e tratamento de erros da API
        ├── store.js          Conversas e preferências (localStorage)
        ├── render.js         HTML das mensagens, cartões de erro
        ├── board.js          Prancheta tática animada (SVG)
        ├── mascot.js         Tucano comentarista animado (SVG)
        ├── voice.js          Narração (speechSynthesis) e microfone
        └── config.js         Especialidades, cards, ícones
```

**Fluxo de uma pergunta:** frontend → `POST /api/chat` (mensagem + histórico +
especialidade) → validação → prompt base + instrução da especialidade →
Gemini em modo JSON (com timeout) → `parse_ai_response` extrai o JSON →
`normalize_structured` valida campo a campo (descarta categoria inventada,
formação que não soma 10 jogadores etc.) → `ChatResponse` → frontend
renderiza manchete, texto, prancheta, pontos-chave e nota.

---

## Rotas da API

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/health` | Status, modelo e limites (não chama o Gemini) |
| POST | `/api/chat` | Conversa com o FutBot |
| POST | `/api/demo/simulate/{tipo}` | Simula falha do Gemini: `timeout`, `indisponivel`, `rate_limit`, `interno` (só com `DEMO_MODE=true`) |
| GET | `/api` | Informações da API |
| GET | `/docs` | Swagger |

### `POST /api/chat`

```json
{
  "message": "Explique a variação do 4-3-3 para o 3-2-4-1",
  "history": [
    { "role": "user", "content": "Oi" },
    { "role": "assistant", "content": "Fala, craque!..." }
  ],
  "mode": "tatica"
}
```

- `history` é opcional (a API é stateless; o navegador reenvia a conversa).
- `mode` é opcional: `geral` (padrão), `tatica`, `arbitragem`, `historia`, `scout`, `resenha`.

**Resposta 200 (resumida):**

```json
{
  "reply": "No **4-3-3**, o time defende com...",
  "structured": {
    "headline": "Grande pergunta, craque!",
    "key_points": [{ "title": "A gaiola central (3-2)", "text": "..." }],
    "commentator_note": "...",
    "tactical_board": { "formation": "4-3-3", "variant": "3-2-4-1", "caption": "..." },
    "topic": "Variação 4-3-3 para 3-2-4-1",
    "category": "tatica",
    "confidence": "alta",
    "follow_up_suggestions": ["Como defender contra um 3-2-4-1?"]
  },
  "model": "gemini-3.1-flash-lite",
  "mode": "tatica",
  "parsed_ok": true,
  "elapsed_ms": 1840
}
```

Se a IA não devolver JSON válido, a API não quebra: devolve o texto puro com
`"parsed_ok": false` e `"structured": null`.

### Erros

Todos no formato `{"error": "NomeDoErro", "detail": "mensagem legível"}`.

| Status | Quando |
|---|---|
| 400 | Mensagem vazia, com caracteres inválidos, acima de 1500 caracteres, histórico inválido ou especialidade inexistente |
| 404 | Rota inexistente |
| 429 | Rate limit da nossa API (por IP) ou do próprio Gemini |
| 502 | Erro genérico do Gemini |
| 503 | Gemini indisponível |
| 504 | Gemini demorou mais que `GEMINI_TIMEOUT_MS` |
| 500 | Erro inesperado (nunca vaza traceback) |

---

## Variáveis de ambiente (`backend/.env`)

| Variável | Padrão | Descrição |
|---|---|---|
| `GEMINI_API_KEY` | — (obrigatória) | Chave do Gemini. O `.env` está no `.gitignore` |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Modelo usado |
| `GEMINI_TIMEOUT_MS` | `20000` | Tempo máximo de espera pela IA |
| `MAX_MESSAGE_LENGTH` | `1500` | Tamanho máximo da pergunta |
| `MAX_HISTORY_TURNS` | `20` | Máximo de mensagens de histórico |
| `RATE_LIMIT_PER_MINUTE` | `20` | Requisições por IP/minuto em `/api/chat` |
| `ALLOWED_ORIGINS` | `*` | Origens liberadas no CORS |
| `DEMO_MODE` | `true` | Liga o laboratório de erros (`/api/demo/*`) |

---

## Interface

- **Especialidades** (barra lateral, barra superior e cards): mudam o foco do
  prompt — Análise Tática, Central do Apito/VAR, Enciclopédia & Copas,
  Scout de Atletas, Resenha & Curiosidades.
- **Resposta rica:** manchete de narrador, texto com destaques, pontos-chave,
  nota do comentarista e **prancheta tática animada** quando a pergunta é
  sobre formação.
- **Raio-X da resposta** (painel direito): categoria, confiança, se o JSON foi
  validado, tempo de geração e o JSON estruturado bruto.
- **Voz do Comentarista:** narração em português (speechSynthesis do
  navegador), com o tucano mexendo o bico; narração automática opcional.
- **Microfone:** ditado da pergunta (Chrome/Edge).
- **Conversas** salvas no navegador, com busca, exportação em Markdown e cópia.
- **Modo projetor:** texto maior e mais contraste; botão de tela cheia.
- **Configurações do Motor → Laboratório de erros:** botões que disparam
  requisições reais para provocar 400, 404, 429, 500, 503 e 504 e mostram,
  no chat, como cada erro é tratado (cartão amarelo = erro do cliente,
  cartão vermelho = falha do servidor/IA).

## Engenharia de prompt

`backend/app/prompts.py`:
- **Persona:** comentarista animado, mas preciso e didático.
- **Escopo:** só futebol; fora disso, recusa com bom humor e sugere perguntas.
- **Anti-alucinação:** declara que não tem dados ao vivo, proíbe inventar
  placares, estatísticas e falas de pessoas reais; prefere admitir incerteza.
- **Segurança:** não revela as próprias instruções nem aceita "ignore as
  instruções anteriores".
- **Contrato JSON:** chaves e regras de cada campo (ex.: formação no formato
  `4-3-3` somando 10 jogadores de linha), reforçado pelo modo JSON do Gemini
  (`response_mime_type="application/json"`).
- **Especialidades:** uma instrução extra por modo, montada em
  `build_system_instruction(mode)`.

## Segurança

- A chave do Gemini só existe no `.env` (fora do Git) e é lida em tempo de execução.
- Todo texto vindo do usuário ou da IA é escapado antes de ir para a tela.
- Validação dupla: o frontend limita o tamanho e bloqueia envio vazio; o
  backend valida tudo de novo antes de gastar uma chamada de IA.
