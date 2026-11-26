/**
 * Funções que transformam os dados da conversa em HTML.
 * Todo texto vindo do usuário ou da IA passa por escapeHtml antes de ir
 * para a tela (evita injeção de HTML/script).
 */
import { icon, MODES, CATEGORY_LABELS } from "./config.js";
import { createMascot } from "./mascot.js";
import { renderBoard } from "./board.js";

export function escapeHtml(s = "") {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function inline(s) {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong class="hl">$1</strong>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>");
}

/** Markdown mínimo: parágrafos, listas "- " / "1." e **destaque**. */
export function renderRich(text = "") {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split("\n").filter((l) => l.trim());
      if (lines.length && lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
      }
      if (lines.length && lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
        return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`;
      }
      return `<p>${lines.map(inline).join("<br>")}</p>`;
    })
    .join("");
}

export const fmtTime = (ts) =>
  new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/* ------------------------------------------------------------------ */

export function renderUserMessage(msg) {
  const el = document.createElement("div");
  el.className = "msg msg-user";
  el.innerHTML = `
    <div class="msg-meta"><span>Você</span><span class="sep">•</span><span>${fmtTime(msg.at)}</span></div>
    <div class="user-bubble">${inline(msg.content)}</div>
    <div class="msg-sub">${icon("check", 12)} Enviada em ${escapeHtml(MODES[msg.mode]?.label || "Arena Central")}</div>`;
  return el;
}

function botShell(msg, extraBadge = "") {
  const el = document.createElement("div");
  el.className = "msg msg-bot";
  el.dataset.msgId = msg.id;
  const avatar = createMascot("sm");
  el.appendChild(avatar);
  const col = document.createElement("div");
  col.className = "bot-col";
  col.innerHTML = `
    <div class="msg-meta">
      <span class="bot-name">FutBot Comentarista</span>
      <span class="verified">${icon("check", 10)}</span>
      ${extraBadge}
      <span class="sep">•</span><span>${fmtTime(msg.at)}</span>
    </div>`;
  el.appendChild(col);
  return { el, col };
}

export function renderBotMessage(msg, handlers) {
  const s = msg.structured || {};
  const mode = MODES[msg.meta?.mode] || MODES.geral;
  const { el, col } = botShell(msg, `<span class="mode-badge">${escapeHtml(mode.short === "Geral" ? "Especialista" : mode.short)}</span>`);

  const card = document.createElement("div");
  card.className = "bot-card";

  const parts = [];
  if (s.headline) parts.push(`<h3 class="bot-headline">“${escapeHtml(s.headline)}”</h3>`);
  parts.push(`<div class="bot-answer rich">${renderRich(msg.content)}</div>`);
  card.innerHTML = parts.join("");

  if (s.tactical_board) card.appendChild(withReveal(renderBoard(s.tactical_board)));

  if (s.key_points?.length) {
    const grid = document.createElement("div");
    grid.className = `kp-grid kp-${s.key_points.length}`;
    grid.innerHTML = s.key_points
      .map(
        (kp, i) => `
        <div class="kp">
          <div class="kp-title"><span class="kp-num">${i + 1}</span>${escapeHtml(kp.title)}</div>
          <p>${inline(kp.text)}</p>
        </div>`
      )
      .join("");
    card.appendChild(withReveal(grid));
  }

  if (s.commentator_note) {
    const note = document.createElement("div");
    note.className = "c-note";
    note.innerHTML = `
      <div class="c-note-icon">${icon("bulb", 18)}</div>
      <div>
        <div class="c-note-head">Nota do comentarista
          ${s.confidence ? `<span class="conf conf-${s.confidence}">confiança ${s.confidence}</span>` : ""}
        </div>
        <p>${inline(s.commentator_note)}</p>
      </div>`;
    card.appendChild(withReveal(note));
  }

  // Rodapé: ações + metadados reais da resposta
  const foot = document.createElement("div");
  foot.className = "bot-foot";
  const tags = [];
  if (s.category) tags.push(`<span class="tag">${escapeHtml(CATEGORY_LABELS[s.category] || s.category)}</span>`);
  if (s.confidence && !s.commentator_note)
    tags.push(`<span class="conf conf-${s.confidence}">confiança ${s.confidence}</span>`);
  if (msg.meta?.parsed_ok === false) tags.push(`<span class="tag tag-warn">texto livre</span>`);
  foot.innerHTML = `
    <div class="bot-actions">
      <button type="button" class="btn-voice" data-act="speak">${icon("speaker", 15)}<span>Ouvir narração</span></button>
      <button type="button" class="icon-btn sm" data-act="copy" title="Copiar resposta">${icon("copy", 15)}</button>
      <button type="button" class="icon-btn sm" data-act="redo" title="Gerar outra resposta">${icon("redo", 15)}</button>
    </div>
    <div class="bot-meta-row">
      <button type="button" class="icon-btn xs ${msg.rating === "up" ? "is-on" : ""}" data-act="up" title="Boa resposta">${icon("up", 14)}</button>
      <button type="button" class="icon-btn xs ${msg.rating === "down" ? "is-on" : ""}" data-act="down" title="Resposta ruim">${icon("down", 14)}</button>
      <span class="sep">•</span>
      <span>Gerado em ${((msg.meta?.elapsed_ms || 0) / 1000).toFixed(1)}s</span>
      ${tags.join("")}
    </div>`;
  card.appendChild(foot);
  col.appendChild(card);

  foot.querySelectorAll("[data-act]").forEach((b) =>
    b.addEventListener("click", () => handlers.onAction(b.dataset.act, msg, b))
  );

  return el;
}

function withReveal(node) {
  node.classList.add("reveal");
  return node;
}

export function renderThinking(line) {
  const el = document.createElement("div");
  el.className = "msg msg-bot msg-thinking";
  const avatar = createMascot("sm");
  avatar.classList.add("is-thinking");
  el.appendChild(avatar);
  const col = document.createElement("div");
  col.className = "bot-col";
  col.innerHTML = `
    <div class="thinking-card">
      <div class="thinking-ball"></div>
      <span class="thinking-line">${escapeHtml(line)}</span>
    </div>`;
  el.appendChild(col);
  return el;
}

/** Erro como "cartão": amarelo = erro do cliente; vermelho = falha do servidor/IA. */
export function renderErrorMessage(msg, handlers) {
  const status = msg.error.status;
  const red = status === 0 || status >= 500;
  const { el, col } = botShell(msg);
  el.classList.add("msg-error");
  el.querySelector(".mascot").classList.add("is-sad");
  const title =
    status === 0 ? "Sem conexão com a API"
    : status === 429 ? "Calma, craque! Muitas jogadas seguidas"
    : status === 404 ? "Lance fora do campo"
    : status === 400 ? "Jogada irregular"
    : status === 504 ? "A IA demorou demais"
    : status === 503 ? "A IA saiu de campo"
    : "Falha inesperada";
  const card = document.createElement("div");
  card.className = `err-card ${red ? "is-red" : "is-yellow"}`;
  card.innerHTML = `
    <div class="err-flag"><span class="err-cardicon"></span>${red ? "Cartão vermelho" : "Cartão amarelo"}</div>
    <h4>${escapeHtml(title)}</h4>
    <p>${escapeHtml(msg.error.detail)}</p>
    <div class="err-meta">
      <span class="err-code">HTTP ${status || "—"}</span>
      <span class="err-name">${escapeHtml(msg.error.name)}</span>
    </div>
    ${msg.error.raw ? `<details class="err-raw"><summary>Resposta da API (JSON)</summary><pre>${escapeHtml(JSON.stringify(msg.error.raw, null, 2))}</pre></details>` : ""}
    ${msg.retryable ? `<button type="button" class="btn-retry">${icon("redo", 14)} Tentar de novo</button>` : ""}`;
  card.querySelector(".btn-retry")?.addEventListener("click", () => handlers.onRetry(msg));
  col.appendChild(card);
  return el;
}

export function renderLabMessage(msg) {
  const el = document.createElement("div");
  el.className = "msg msg-lab";
  el.innerHTML = `<div class="lab-pill">${icon("flask", 14)} Laboratório de erros · <strong>${escapeHtml(msg.content)}</strong></div>`;
  return el;
}
