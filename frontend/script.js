/**
 * Frontend do FutBot. Sem build step (JS puro), consome a API FastAPI
 * local. Mantém o histórico da conversa em memória (client-side) e
 * reenvia a cada requisição, já que o backend é stateless.
 */
const API_BASE_URL = window.FUTBOT_API_BASE_URL || "http://localhost:8000";
const HEALTHCHECK_INTERVAL_MS = 15000;
const MAX_MESSAGE_LENGTH = 1500;

const chatEl = document.getElementById("chat");
const welcomeEl = document.getElementById("welcome");
const messagesEl = document.getElementById("messages");
const quickPromptsEl = document.getElementById("quickPrompts");
const composerEl = document.getElementById("composer");
const inputEl = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const sendIcon = document.getElementById("sendIcon");
const sendSpinner = document.getElementById("sendSpinner");
const charCounterEl = document.getElementById("charCounter");
const errorBannerEl = document.getElementById("errorBanner");
const errorTextEl = document.getElementById("errorText");
const errorCloseEl = document.getElementById("errorClose");
const statusDotEl = document.getElementById("statusDot");
const statusTextEl = document.getElementById("statusText");
const themeToggleEl = document.getElementById("themeToggle");
const iconSun = document.getElementById("iconSun");
const iconMoon = document.getElementById("iconMoon");

/** @type {{role: "user"|"assistant", content: string}[]} */
let history = [];
let isBusy = false;

// ---------- Tema (claro/escuro) ----------

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  iconSun.hidden = theme === "dark";
  iconMoon.hidden = theme !== "dark";
  try {
    localStorage.setItem("futbot-theme", theme);
  } catch (err) {
    /* localStorage indisponível (modo privado etc.) — segue sem persistir */
  }
}

function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem("futbot-theme");
  } catch (err) {
    /* ignora */
  }
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved || (prefersDark ? "dark" : "light"));
}

themeToggleEl.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  applyTheme(current === "dark" ? "light" : "dark");
});

// ---------- Utilidades de UI ----------

function scrollToBottom() {
  chatEl.scrollTop = chatEl.scrollHeight;
}

function formatTime(date) {
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function hideWelcome() {
  if (welcomeEl && !welcomeEl.hidden) {
    welcomeEl.style.animation = "fadeIn 0.2s ease reverse";
    welcomeEl.hidden = true;
  }
}

function appendUserMessage(text) {
  hideWelcome();
  const row = document.createElement("div");
  row.className = "msg msg-user";
  row.innerHTML = `
    <div class="msg-col">
      <div class="bubble"></div>
      <div class="timestamp">${formatTime(new Date())}</div>
    </div>
    <div class="avatar avatar-user">EU</div>
  `;
  row.querySelector(".bubble").textContent = text;
  messagesEl.appendChild(row);
  scrollToBottom();
}

function appendBotMessage(text, structured) {
  const row = document.createElement("div");
  row.className = "msg msg-bot";

  const avatar = document.createElement("div");
  avatar.className = "avatar avatar-bot";
  avatar.textContent = "⚽";
  row.appendChild(avatar);

  const col = document.createElement("div");
  col.className = "msg-col";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  col.appendChild(bubble);

  if (structured && (structured.category || structured.confidence)) {
    const tags = document.createElement("div");
    tags.className = "tags";
    if (structured.category) {
      const t = document.createElement("span");
      t.className = "tag";
      t.textContent = structured.category.replace(/_/g, " ");
      tags.appendChild(t);
    }
    if (structured.confidence) {
      const t = document.createElement("span");
      t.className = `tag ${structured.confidence === "baixa" ? "tag-confidence-baixa" : ""}`;
      t.textContent = `confiança: ${structured.confidence}`;
      tags.appendChild(t);
    }
    col.appendChild(tags);
  }

  if (structured && structured.follow_up_suggestions && structured.follow_up_suggestions.length) {
    const suggestions = document.createElement("div");
    suggestions.className = "suggestions";
    structured.follow_up_suggestions.forEach((s) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "suggestion-chip";
      chip.textContent = s;
      chip.addEventListener("click", () => submitMessage(s));
      suggestions.appendChild(chip);
    });
    col.appendChild(suggestions);
  }

  const time = document.createElement("div");
  time.className = "timestamp";
  time.textContent = formatTime(new Date());
  col.appendChild(time);

  row.appendChild(col);
  messagesEl.appendChild(row);
  scrollToBottom();
}

function appendTypingIndicator() {
  const row = document.createElement("div");
  row.className = "msg msg-bot typing";
  row.id = "typingIndicator";
  row.innerHTML = `
    <div class="avatar avatar-bot">⚽</div>
    <div class="msg-col">
      <div class="bubble">
        <span class="typing-ball"></span>
        <span class="typing-label">FutBot está pensando…</span>
      </div>
    </div>
  `;
  messagesEl.appendChild(row);
  scrollToBottom();
}

function removeTypingIndicator() {
  const el = document.getElementById("typingIndicator");
  if (el) el.remove();
}

function showError(message) {
  errorTextEl.textContent = message;
  errorBannerEl.hidden = false;
}

function clearError() {
  errorBannerEl.hidden = true;
  errorTextEl.textContent = "";
}

errorCloseEl.addEventListener("click", clearError);

function setBusy(busy) {
  isBusy = busy;
  sendBtn.disabled = busy;
  inputEl.disabled = busy;
  sendIcon.hidden = busy;
  sendSpinner.hidden = !busy;
}

// ---------- Healthcheck ----------

async function checkHealth() {
  try {
    const resp = await fetch(`${API_BASE_URL}/api/health`);
    if (!resp.ok) throw new Error("unhealthy");
    statusDotEl.className = "dot dot-ok";
    statusTextEl.textContent = "API conectada";
  } catch (err) {
    statusDotEl.className = "dot dot-error";
    statusTextEl.textContent = "API indisponível";
  }
}

// ---------- Envio de mensagens ----------

async function submitMessage(message) {
  if (isBusy || !message.trim()) return;
  clearError();
  const trimmed = message.trim();
  appendUserMessage(trimmed);
  history.push({ role: "user", content: trimmed });
  setBusy(true);
  appendTypingIndicator();

  try {
    const resp = await fetch(`${API_BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: trimmed, history: history.slice(0, -1) }),
    });

    const body = await resp.json().catch(() => null);

    if (!resp.ok) {
      const detail = body?.detail || `Erro ${resp.status} ao falar com a API.`;
      throw new Error(detail);
    }

    removeTypingIndicator();
    appendBotMessage(body.reply, body.structured);
    history.push({ role: "assistant", content: body.reply });
    statusDotEl.className = "dot dot-ok";
    statusTextEl.textContent = "API conectada";
  } catch (err) {
    removeTypingIndicator();
    showError(err.message || "Não foi possível falar com o FutBot agora.");
    statusDotEl.className = "dot dot-error";
    statusTextEl.textContent = "erro na última requisição";
  } finally {
    setBusy(false);
    inputEl.focus();
  }
}

// ---------- Composer (textarea auto-resize + contador) ----------

function autoResizeTextarea() {
  inputEl.style.height = "auto";
  inputEl.style.height = Math.min(inputEl.scrollHeight, 120) + "px";
}

function updateCharCounter() {
  const len = inputEl.value.length;
  charCounterEl.textContent = `${len} / ${MAX_MESSAGE_LENGTH}`;
  charCounterEl.style.color = len > MAX_MESSAGE_LENGTH * 0.9 ? "var(--error)" : "var(--muted)";
}

inputEl.addEventListener("input", () => {
  autoResizeTextarea();
  updateCharCounter();
});

inputEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    composerEl.requestSubmit();
  }
});

composerEl.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = inputEl.value;
  if (!text.trim()) return;
  inputEl.value = "";
  autoResizeTextarea();
  updateCharCounter();
  submitMessage(text);
});

quickPromptsEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".quick-chip");
  if (!btn) return;
  submitMessage(btn.dataset.prompt);
});

// ---------- Boot ----------

initTheme();
updateCharCounter();
checkHealth();
setInterval(checkHealth, HEALTHCHECK_INTERVAL_MS);
