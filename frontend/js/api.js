/**
 * Camada de comunicação com a API FastAPI.
 * Toda resposta de erro da API vem no formato {error, detail}; aqui ela
 * vira um ApiError com o status HTTP, para a interface decidir como exibir.
 */

// Se a página foi aberta pela própria API (http://localhost:8000), usamos a
// mesma origem. Se veio do "python -m http.server 5500", apontamos pra 8000.
export const API_BASE_URL =
  window.FUTBOT_API_BASE_URL ??
  (location.protocol === "file:" || location.port === "5500" ? "http://localhost:8000" : "");

export class ApiError extends Error {
  constructor(status, error, detail, raw) {
    super(detail);
    this.status = status;
    this.error = error;
    this.raw = raw;
  }
}

async function request(path, options = {}) {
  let resp;
  try {
    resp = await fetch(`${API_BASE_URL}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch (err) {
    // A API nem respondeu (servidor desligado, sem rede...)
    throw new ApiError(0, "NetworkError", "Não foi possível conectar à API do FutBot. Ela está rodando?", null);
  }

  const body = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new ApiError(
      resp.status,
      body?.error || "HTTPError",
      body?.detail || `Erro ${resp.status} ao falar com a API.`,
      body
    );
  }
  return body;
}

export function sendChat({ message, history, mode }) {
  return request("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message, history, mode }),
  });
}

export async function checkHealth() {
  const started = performance.now();
  const body = await request("/api/health");
  return { ...body, latency: Math.round(performance.now() - started) };
}

/** Usado pelo Laboratório de Erros: dispara uma requisição "crua". */
export function rawRequest(path, options) {
  return request(path, options);
}
