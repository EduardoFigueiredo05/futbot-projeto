/**
 * FutBot — controlador da interface.
 * Liga os módulos: api (HTTP), store (estado), render (HTML das mensagens),
 * board (prancheta), voice (narração/microfone) e mascot (tucano animado).
 */
import { sendChat, checkHealth, rawRequest, ApiError } from "./js/api.js";
import { state, save, uid, activeConversation, createConversation, deleteConversation, historyFor } from "./js/store.js";
import { icon, MODES, HOME_CARDS, QUICK_PROMPTS, TRENDING, THINKING_LINES, CATEGORY_LABELS } from "./js/config.js";
import { createMascot, setTalking, stopAllTalking } from "./js/mascot.js";
import { renderUserMessage, renderBotMessage, renderThinking, renderErrorMessage, renderLabMessage, escapeHtml, fmtTime } from "./js/render.js";
import { speak, stopSpeaking as stopSynth, isSpeaking, voiceSupported, micSupported, listen } from "./js/voice.js";

const $ = (id) => document.getElementById(id);
const els = {
  shell: $("shell"), sidebar: $("sidebar"), scrim: $("scrim"), insights: $("insights"),
  homeView: $("homeView"), chatView: $("chatView"), content: $("content"), messages: $("messages"),
  input: $("input"), sendBtn: $("sendBtn"), counter: $("counter"), composer: $("composer"),
  convList: $("convList"), convEmpty: $("convEmpty"), modeList: $("modeList"), modeBar: $("modeBar"),
  followupsBar: $("followupsBar"), trending: $("trending"),
};

let busy = false;
let health = null;
let maxLen = 1500;

/* ======================================================================
   Inicialização
   ====================================================================== */

function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => {
    if (!el.dataset.hydrated) {
      el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon, el.classList.contains("brand-logo") ? 22 : 18));
      el.dataset.hydrated = "1";
    }
  });
}

function buildStatic() {
  $("heroMascot").appendChild(createMascot("lg", { badge: "No ar", animated: true }));
  $("voiceMascot").appendChild(createMascot("xs"));

  // Barra de especialidades (tela inicial)
  els.modeBar.innerHTML =
    `<div class="mb-live"><span class="live-dot"></span><div><b>Ao vivo</b><small>Gemini conectado</small></div></div>` +
    Object.entries(MODES)
      .filter(([k]) => k !== "geral")
      .map(([k, m]) => `<button type="button" class="mb-mode" data-mode="${k}">${icon(m.icon, 16)}<span>${m.label}</span></button>`)
      .join("") +
    `<div class="mb-latency">${icon("bolt", 14)}<div><b>Latência</b><small id="mbLatency">— ms</small></div></div>`;

  QUICK_PROMPTS.forEach((q) => $("quickPrompts").appendChild(chip(q, "chip")));
  TRENDING.forEach((q) => els.trending.appendChild(chip(q, "chip chip-sm")));

  $("homeCards").innerHTML = HOME_CARDS.map(
    (c, i) => `
    <button type="button" class="card" data-i="${i}" style="--d:${i * 60}ms">
      <div class="card-top"><span class="card-ic">${icon(c.icon, 20)}</span><span class="card-tag">${c.tag}</span></div>
      <h3>${c.title}</h3>
      <p>“${c.prompt}”</p>
      <span class="card-cta">${c.cta} ${icon("arrow", 13)}</span>
    </button>`
  ).join("");
  $("homeCards").querySelectorAll(".card").forEach((b) =>
    b.addEventListener("click", () => {
      const c = HOME_CARDS[+b.dataset.i];
      setMode(c.mode);
      ask(c.prompt, { mode: c.mode, fresh: true });
    })
  );

  els.modeList.innerHTML = Object.entries(MODES)
    .map(([k, m]) => `<li><button type="button" data-mode="${k}">${icon(m.icon, 16)}<span>${m.label}</span></button></li>`)
    .join("");

  document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  hydrateIcons();
}

function chip(q, cls) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.innerHTML = `${q.icon ? icon(q.icon, 14) : ""}<span>${escapeHtml(q.text)}</span>`;
  b.addEventListener("click", () => {
    if (q.mode) setMode(q.mode);
    ask(q.prompt, { mode: q.mode || state.mode });
  });
  return b;
}

/* ======================================================================
   Especialidade (modo) e navegação
   ====================================================================== */

function setMode(mode) {
  if (!MODES[mode]) return;
  state.mode = mode;
  save();
  const m = MODES[mode];
  $("crumbMode").textContent = mode === "geral" ? "Conversa livre" : m.label;
  $("engineMode").textContent = m.label;
  document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("is-active", b.dataset.mode === mode));
  els.input.placeholder =
    mode === "geral"
      ? "Pergunte sobre regras, táticas, histórias lendárias ou um lance polêmico…"
      : `${m.label}: ${m.desc.toLowerCase()}…`;
}

function showView() {
  const conv = activeConversation();
  const inChat = Boolean(conv && conv.messages.length);
  els.homeView.hidden = inChat;
  els.chatView.hidden = !inChat;
  els.trending.hidden = inChat;
  els.shell.classList.toggle("is-chat", inChat);
  if (!inChat) {
    els.followupsBar.hidden = true;
    els.content.scrollTop = 0;
  }
}

function renderConvList() {
  const term = $("convSearch").value.trim().toLowerCase();
  const list = state.conversations.filter((c) => c.messages.length && (!term || c.title.toLowerCase().includes(term)));
  els.convEmpty.hidden = list.length > 0;
  els.convList.innerHTML = list
    .slice(0, 12)
    .map(
      (c) => `
      <li class="${c.id === state.activeId ? "is-active" : ""}">
        <button type="button" class="conv-open" data-id="${c.id}">${icon(MODES[c.mode]?.icon || "ball", 15)}<span>${escapeHtml(c.title)}</span></button>
        <button type="button" class="conv-del" data-del="${c.id}" title="Apagar conversa">${icon("close", 13)}</button>
      </li>`
    )
    .join("");
  els.convList.querySelectorAll(".conv-open").forEach((b) => b.addEventListener("click", () => openConversation(b.dataset.id)));
  els.convList.querySelectorAll(".conv-del").forEach((b) =>
    b.addEventListener("click", () => {
      deleteConversation(b.dataset.del);
      renderAll();
      toast("Conversa apagada");
    })
  );
}

function openConversation(id) {
  stopSpeaking();
  state.activeId = id;
  const conv = activeConversation();
  if (conv) setMode(conv.mode);
  save();
  renderAll();
  closeDrawers();
}

function newConversation() {
  stopSpeaking();
  state.activeId = null;
  save();
  renderAll();
  closeDrawers();
  els.input.focus();
}

/* ======================================================================
   Renderização da conversa
   ====================================================================== */

const handlers = {
  onAsk: (q) => ask(q),
  onRetry: (msg) => retry(msg),
  onAction: (act, msg, btn) => messageAction(act, msg, btn),
};

function renderMessage(msg) {
  if (msg.role === "user") return renderUserMessage(msg);
  if (msg.role === "assistant") return renderBotMessage(msg, handlers);
  if (msg.role === "error") return renderErrorMessage(msg, handlers);
  if (msg.role === "lab") return renderLabMessage(msg);
  return document.createElement("div");
}

function renderAll() {
  const conv = activeConversation();
  els.messages.innerHTML = "";
  if (conv) {
    const sep = document.createElement("div");
    sep.className = "kickoff";
    sep.innerHTML = `${icon("whistle", 13)} Início da conversa · ${escapeHtml(MODES[conv.mode]?.label || "Arena Central")} · ${fmtTime(conv.createdAt)}`;
    els.messages.appendChild(sep);
    conv.messages.forEach((m) => {
      const el = renderMessage(m);
      el.classList.add("no-anim");
      els.messages.appendChild(el);
    });
  }
  renderConvList();
  updateConvHeader();
  updateInsights();
  showView();
  if (conv && conv.messages.length) scrollToBottom(false);
  else els.content.scrollTop = 0;
}

function appendMessage(msg) {
  const el = renderMessage(msg);
  els.messages.appendChild(el);
  scrollToBottom();
  return el;
}

function scrollToBottom(smooth = true) {
  requestAnimationFrame(() => els.content.scrollTo({ top: els.content.scrollHeight, behavior: smooth ? "smooth" : "auto" }));
}

function updateConvHeader() {
  const conv = activeConversation();
  if (!conv) return;
  const m = MODES[conv.mode] || MODES.geral;
  $("convTitle").textContent = conv.title;
  $("convIcon").innerHTML = icon(m.icon, 22);
  $("convModel").textContent = health?.model ? `Gemini · ${health.model}` : "Gemini";
  const answers = conv.messages.filter((x) => x.role === "assistant").length;
  $("convCount").textContent = `${answers} ${answers === 1 ? "resposta" : "respostas"}`;
  updateSessionAge();
}

function updateSessionAge() {
  const conv = activeConversation();
  if (!conv) return;
  const min = Math.floor((Date.now() - conv.createdAt) / 60000);
  $("convSession").textContent = min < 1 ? "Sessão iniciada agora" : `Sessão ativa há ${min} min`;
}

function lastAnswer() {
  const conv = activeConversation();
  if (!conv) return null;
  for (let i = conv.messages.length - 1; i >= 0; i--) if (conv.messages[i].role === "assistant") return conv.messages[i];
  return null;
}

/** Painel direito: mostra os metadados REAIS que a API devolveu. */
function updateInsights() {
  const msg = lastAnswer();
  const xray = $("xray");
  const sugs = $("panelSuggestions");
  els.followupsBar.innerHTML = "";
  els.followupsBar.hidden = true;

  if (!msg) {
    xray.innerHTML = `<p class="muted">Faça uma pergunta para ver como a IA estruturou a resposta.</p>`;
    sugs.innerHTML = `<p class="muted">As sugestões da IA aparecem aqui.</p>`;
    return;
  }
  const s = msg.structured || {};
  const conf = s.confidence || null;
  const level = { alta: 3, media: 2, baixa: 1 }[conf] || 0;

  xray.innerHTML = `
    <div class="xr-topic">${escapeHtml(s.topic || "Sem tópico")}</div>
    <div class="xr-row"><span>Categoria</span><b>${escapeHtml(CATEGORY_LABELS[s.category] || "—")}</b></div>
    <div class="xr-row"><span>Confiança</span>
      <span class="meter meter-${conf || "none"}" title="${conf || "não informada"}"><i class="${level >= 1 ? "on" : ""}"></i><i class="${level >= 2 ? "on" : ""}"></i><i class="${level >= 3 ? "on" : ""}"></i></span>
    </div>
    <div class="xr-row"><span>JSON da IA</span><b class="${msg.meta?.parsed_ok ? "ok" : "warn"}">${msg.meta?.parsed_ok ? "validado ✓" : "texto livre"}</b></div>
    <div class="xr-row"><span>Tempo de geração</span><b>${((msg.meta?.elapsed_ms || 0) / 1000).toFixed(2)} s</b></div>
    <div class="xr-row"><span>Especialidade</span><b>${escapeHtml(MODES[msg.meta?.mode]?.label || "Arena Central")}</b></div>
    <div class="xr-row"><span>Blocos</span><b>${[
      s.headline && "manchete",
      s.key_points?.length && `${s.key_points.length} pontos`,
      s.tactical_board && "prancheta",
      s.commentator_note && "nota",
    ].filter(Boolean).join(" · ") || "texto"}</b></div>
    <details class="xr-json"><summary>Ver JSON estruturado</summary><pre>${escapeHtml(JSON.stringify(s, null, 2))}</pre></details>`;

  $("voiceQuote").textContent = `“${s.headline || msg.content.replace(/\*\*/g, "").slice(0, 110) + "…"}”`;

  const list = s.follow_up_suggestions || [];
  if (list.length) {
    sugs.innerHTML = "";
    list.forEach((q) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "panel-sug";
      b.innerHTML = `<span>${escapeHtml(q)}</span>${icon("arrow", 14)}`;
      b.addEventListener("click", () => ask(q));
      sugs.appendChild(b);
    });
    els.followupsBar.innerHTML = `<span class="quick-label">Sugestões:</span>`;
    list.slice(0, 2).forEach((q) => els.followupsBar.appendChild(chip({ text: q, prompt: q, icon: "arrow" }, "chip chip-sm")));
    els.followupsBar.hidden = false;
  } else {
    sugs.innerHTML = `<p class="muted">Sem sugestões para esta resposta.</p>`;
  }
}

/* ======================================================================
   Envio de perguntas
   ====================================================================== */

async function ask(text, { mode = state.mode, fresh = false } = {}) {
  text = (text || "").trim();
  if (!text || busy) return;
  if (text.length > maxLen) {
    toast(`A pergunta passou de ${maxLen} caracteres.`, "warn");
    return;
  }
  stopSpeaking();

  let conv = activeConversation();
  if (!conv || fresh) conv = createConversation(mode);
  if (!conv.messages.length) conv.mode = mode;

  const userMsg = { id: uid(), role: "user", content: text, mode, at: Date.now() };
  conv.messages.push(userMsg);
  conv.updatedAt = Date.now();
  save();
  if (conv.messages.length === 1) renderAll();
  else appendMessage(userMsg);

  els.input.value = "";
  updateComposer();

  const history = historyFor(conv, conv.messages.length - 1);
  await runRequest(conv, () => sendChat({ message: text, history, mode }), {
    onSuccess: (res) => {
      const s = res.structured || null;
      const botMsg = {
        id: uid(), role: "assistant", content: res.reply, structured: s, at: Date.now(),
        meta: { elapsed_ms: res.elapsed_ms, model: res.model, parsed_ok: res.parsed_ok, mode: res.mode },
      };
      if (conv.title === "Nova conversa") conv.title = s?.topic || text.slice(0, 42);
      conv.messages.push(botMsg);
      save();
      appendMessage(botMsg);
      renderConvList();
      updateConvHeader();
      updateInsights();
      if (state.settings.narrator) narrate(botMsg);
    },
    retryText: text,
    mode,
  });
}

/** Executa uma chamada à API mostrando o mascote "pensando" e tratando erros. */
async function runRequest(conv, call, { onSuccess, retryText = null, mode = state.mode }) {
  busy = true;
  updateComposer();
  let lineIdx = 0;
  const thinking = renderThinking(THINKING_LINES[0]);
  els.messages.appendChild(thinking);
  scrollToBottom();
  const ticker = setInterval(() => {
    lineIdx = (lineIdx + 1) % THINKING_LINES.length;
    const el = thinking.querySelector(".thinking-line");
    el.classList.remove("swap");
    void el.offsetWidth;
    el.textContent = THINKING_LINES[lineIdx];
    el.classList.add("swap");
  }, 1400);

  try {
    const res = await call();
    thinking.remove();
    onSuccess(res);
  } catch (err) {
    thinking.remove();
    const e = err instanceof ApiError ? err : new ApiError(0, "Error", String(err), null);
    const errMsg = {
      id: uid(), role: "error", at: Date.now(), mode,
      error: { status: e.status, name: e.error, detail: e.message, raw: e.raw },
      retryable: Boolean(retryText) && (e.status === 0 || e.status === 429 || e.status >= 500),
      retryText,
    };
    conv.messages.push(errMsg);
    save();
    appendMessage(errMsg);
    if (e.status === 0) refreshHealth();
  } finally {
    clearInterval(ticker);
    busy = false;
    updateComposer();
  }
}

function retry(errMsg) {
  const conv = activeConversation();
  if (!conv) return;
  const i = conv.messages.findIndex((m) => m.id === errMsg.id);
  if (i > 0 && conv.messages[i - 1].role === "user") conv.messages.splice(i - 1, 2);
  else if (i >= 0) conv.messages.splice(i, 1);
  save();
  renderAll();
  ask(errMsg.retryText, { mode: errMsg.mode });
}

function messageAction(act, msg, btn) {
  const conv = activeConversation();
  if (act === "speak") {
    if (isSpeaking()) {
      stopSpeaking();
      setVoiceButtons(false);
    } else narrate(msg, btn);
  } else if (act === "copy") {
    copyText([msg.structured?.headline, msg.content].filter(Boolean).join("\n\n"), "Resposta copiada");
  } else if (act === "redo") {
    const i = conv.messages.findIndex((m) => m.id === msg.id);
    const prev = conv.messages[i - 1];
    if (!prev || prev.role !== "user" || busy) return;
    conv.messages.splice(i - 1, 2);
    save();
    renderAll();
    ask(prev.content, { mode: prev.mode });
  } else if (act === "up" || act === "down") {
    msg.rating = msg.rating === act ? null : act;
    save();
    btn.parentElement.querySelectorAll('[data-act="up"],[data-act="down"]').forEach((b) =>
      b.classList.toggle("is-on", b.dataset.act === msg.rating)
    );
    if (msg.rating) toast(act === "up" ? "Valeu pelo joinha! 👍" : "Anotado, vamos melhorar.");
  }
}

/* ======================================================================
   Narração (voz do comentarista) e microfone
   ====================================================================== */

function narrate(msg, btn) {
  if (!voiceSupported) return toast("Seu navegador não suporta narração por voz.", "warn");
  const text = [msg.structured?.headline, msg.content].filter(Boolean).join(". ");
  setVoiceButtons(true, btn);
  const talkers = [
    document.querySelector(`[data-msg-id="${msg.id}"] .mascot`),
    document.querySelector("#voiceMascot .mascot"),
  ];
  speak(text, {
    volume: state.settings.volume,
    rate: state.settings.rate,
    onStart: () => setTalking(talkers, true),
    onEnd: () => {
      setTalking(talkers, false);
      setVoiceButtons(false);
    },
  });
}

function setVoiceButtons(on, btn) {
  document.querySelectorAll(".btn-voice").forEach((b) => {
    b.classList.remove("is-playing");
    const label = b.querySelector("span:last-child");
    if (label && b.dataset.label) label.textContent = b.dataset.label;
  });
  if (on) {
    [btn, $("voicePlay")].filter(Boolean).forEach((b) => {
      const label = b.querySelector("span:last-child");
      b.dataset.label = b.dataset.label || label.textContent;
      label.textContent = "Parar narração";
      b.classList.add("is-playing");
    });
  }
}

let recognizer = null;
function toggleMic() {
  if (recognizer) {
    recognizer.stop();
    return;
  }
  const base = els.input.value ? els.input.value.trim() + " " : "";
  recognizer = listen({
    onText: (t) => {
      els.input.value = (base + t).slice(0, maxLen);
      updateComposer();
    },
    onEnd: () => {
      recognizer = null;
      $("micBtn").classList.remove("is-recording");
    },
    onError: (e) => toast(e === "not-allowed" ? "Permita o uso do microfone no navegador." : "Não consegui ouvir. Tente de novo.", "warn"),
  });
  if (recognizer) {
    $("micBtn").classList.add("is-recording");
    toast("Pode falar, estou ouvindo… 🎙️");
  }
}

function stopSpeaking() {
  stopSynth();
  stopAllTalking();
}

/* ======================================================================
   Composer
   ====================================================================== */

function updateComposer() {
  const len = els.input.value.length;
  els.counter.textContent = `${len} / ${maxLen}`;
  els.counter.classList.toggle("is-near", len > maxLen * 0.9);
  els.sendBtn.disabled = busy || !els.input.value.trim();
  els.composer.classList.toggle("is-busy", busy);
  els.input.style.height = "auto";
  els.input.style.height = Math.min(els.input.scrollHeight, 160) + "px";
}

/* ======================================================================
   Saúde da API (status + latência reais)
   ====================================================================== */

async function refreshHealth() {
  try {
    health = await checkHealth();
    maxLen = health.max_message_length || 1500;
    els.input.maxLength = maxLen;
    setStatus(true, `FutBot Online`, health.model);
    $("latencyText").textContent = `${health.latency} ms`;
    const mb = $("mbLatency");
    if (mb) mb.textContent = `${health.latency} ms`;
    $("labOff").hidden = health.demo_mode;
    document.querySelectorAll("[data-lab]").forEach((b) => (b.disabled = !health.demo_mode));
    renderEngineInfo();
  } catch {
    health = null;
    setStatus(false, "API desconectada", "");
    $("latencyText").textContent = "— ms";
  }
  updateComposer();
}

function setStatus(ok, text, model) {
  ["statusDot", "sideDot"].forEach((id) => ($(id).className = `dot ${ok ? "dot-on" : "dot-off"}`));
  $("statusText").textContent = text;
  $("statusModel").textContent = model ? `· ${model}` : "";
  $("sideStatus").textContent = ok ? "API conectada" : "API desconectada";
}

function renderEngineInfo() {
  if (!health) return;
  $("engineInfo").innerHTML = `
    <div><span>Modelo</span><b>${escapeHtml(health.model)}</b></div>
    <div><span>Latência da API</span><b>${health.latency} ms</b></div>
    <div><span>Limite por mensagem</span><b>${health.max_message_length} caracteres</b></div>
    <div><span>Limite de requisições</span><b>${health.rate_limit_per_minute} / minuto</b></div>`;
}

/* ======================================================================
   Laboratório de erros (apresentação)
   ====================================================================== */

const LAB = {
  empty: { label: "Mensagem vazia", run: () => rawRequest("/api/chat", { method: "POST", body: JSON.stringify({ message: "   " }) }) },
  huge: { label: "Texto gigante", run: () => rawRequest("/api/chat", { method: "POST", body: JSON.stringify({ message: "Gol! ".repeat(400) }) }) },
  mode: { label: "Especialidade inválida", run: () => rawRequest("/api/chat", { method: "POST", body: JSON.stringify({ message: "Teste", mode: "basquete" }) }) },
  notfound: { label: "Rota inexistente", run: () => rawRequest("/api/rota-que-nao-existe") },
  rate_limit: { label: "Gemini: limite de requisições", run: () => rawRequest("/api/demo/simulate/rate_limit", { method: "POST" }) },
  indisponivel: { label: "Gemini fora do ar", run: () => rawRequest("/api/demo/simulate/indisponivel", { method: "POST" }) },
  timeout: { label: "Gemini demorou demais", run: () => rawRequest("/api/demo/simulate/timeout", { method: "POST" }) },
  interno: { label: "Erro inesperado no servidor", run: () => rawRequest("/api/demo/simulate/interno", { method: "POST" }) },
};

async function runLab(kind) {
  if (busy) return;
  $("settingsModal").close();
  const test = LAB[kind];
  let conv = activeConversation();
  if (!conv) {
    conv = createConversation(state.mode);
    conv.title = "Laboratório de erros";
  }
  const labMsg = { id: uid(), role: "lab", content: test.label, at: Date.now() };
  conv.messages.push(labMsg);
  save();
  if (conv.messages.length === 1) renderAll();
  else appendMessage(labMsg);
  await runRequest(conv, test.run, {
    onSuccess: () => toast("Esse teste não gerou erro — confira o backend.", "warn"),
  });
  renderConvList();
}

/* ======================================================================
   Exportar / copiar / utilidades
   ====================================================================== */

function conversationMarkdown(conv) {
  const lines = [`# FutBot — ${conv.title}`, "", `_Exportado em ${new Date().toLocaleString("pt-BR")}_`, ""];
  conv.messages.forEach((m) => {
    if (m.role === "user") lines.push(`**Você:** ${m.content}`, "");
    if (m.role === "assistant") {
      if (m.structured?.headline) lines.push(`**FutBot:** _${m.structured.headline}_`, "");
      else lines.push("**FutBot:**", "");
      lines.push(m.content, "");
      m.structured?.key_points?.forEach((k) => lines.push(`- **${k.title}:** ${k.text}`));
      if (m.structured?.tactical_board) {
        const b = m.structured.tactical_board;
        lines.push("", `> Prancheta: ${b.formation}${b.variant ? " → " + b.variant : ""}${b.caption ? " — " + b.caption : ""}`);
      }
      if (m.structured?.commentator_note) lines.push("", `> 💡 ${m.structured.commentator_note}`);
      lines.push("");
    }
  });
  return lines.join("\n");
}

function exportConversation() {
  const conv = activeConversation();
  if (!conv) return;
  const blob = new Blob([conversationMarkdown(conv)], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `futbot-${conv.title.toLowerCase().normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "")}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Conversa exportada em Markdown");
}

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    toast("Não foi possível copiar.", "warn");
  }
}

function toast(text, kind = "ok") {
  const t = document.createElement("div");
  t.className = `toast toast-${kind}`;
  t.textContent = text;
  $("toasts").appendChild(t);
  setTimeout(() => t.classList.add("out"), 2600);
  setTimeout(() => t.remove(), 3000);
}

function closeDrawers() {
  els.shell.classList.remove("sidebar-open", "panel-open");
  els.scrim.hidden = true;
}

function applySettings() {
  document.body.classList.toggle("projector", state.settings.projector);
  $("projectorBtn").classList.toggle("is-on", state.settings.projector);
  $("narratorToggle").classList.toggle("is-on", state.settings.narrator);
  $("autoNarrate").checked = state.settings.narrator;
  $("volume").value = state.settings.volume;
}

/* ======================================================================
   Eventos
   ====================================================================== */

function bindEvents() {
  els.composer.addEventListener("submit", (e) => {
    e.preventDefault();
    ask(els.input.value);
  });
  els.input.addEventListener("input", updateComposer);
  els.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask(els.input.value);
    }
  });
  $("clearInput").addEventListener("click", () => {
    els.input.value = "";
    updateComposer();
    els.input.focus();
  });

  if (micSupported) $("micBtn").addEventListener("click", toggleMic);
  else $("micBtn").hidden = true;

  $("newChat").addEventListener("click", newConversation);
  $("convSearch").addEventListener("input", renderConvList);

  $("narratorToggle").addEventListener("click", () => {
    state.settings.narrator = !state.settings.narrator;
    save();
    applySettings();
    toast(state.settings.narrator ? "Narração automática ligada 🎙️" : "Narração automática desligada");
    if (!state.settings.narrator) stopSpeaking();
  });
  $("autoNarrate").addEventListener("change", (e) => {
    state.settings.narrator = e.target.checked;
    save();
    applySettings();
  });
  $("volume").addEventListener("input", (e) => {
    state.settings.volume = +e.target.value;
    save();
  });
  $("voicePlay").addEventListener("click", () => {
    if (isSpeaking()) {
      stopSpeaking();
      setVoiceButtons(false);
      return;
    }
    const m = lastAnswer();
    if (m) narrate(m, $("voicePlay"));
    else toast("Ainda não há resposta para narrar.", "warn");
  });

  $("projectorBtn").addEventListener("click", () => {
    state.settings.projector = !state.settings.projector;
    save();
    applySettings();
    toast(state.settings.projector ? "Modo projetor ligado: texto maior e mais contraste" : "Modo projetor desligado");
  });
  $("fullscreenBtn").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  });

  $("exportBtn").addEventListener("click", exportConversation);
  $("shareBtn").addEventListener("click", () => {
    const conv = activeConversation();
    if (conv) copyText(conversationMarkdown(conv), "Conversa copiada para a área de transferência");
  });

  // Gavetas (telas menores / projetor com resolução baixa)
  $("openSidebar").addEventListener("click", () => {
    els.shell.classList.add("sidebar-open");
    els.scrim.hidden = false;
  });
  $("closeSidebar").addEventListener("click", closeDrawers);
  $("panelBtn").addEventListener("click", () => {
    if (window.matchMedia("(max-width: 1439px)").matches) {
      els.shell.classList.add("panel-open");
      els.scrim.hidden = false;
    } else {
      els.shell.classList.toggle("panel-hidden");
    }
  });
  $("closePanel").addEventListener("click", closeDrawers);
  els.scrim.addEventListener("click", closeDrawers);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeDrawers();
      stopSpeaking();
      setVoiceButtons(false);
    }
  });

  // Configurações + laboratório
  $("openSettings").addEventListener("click", () => {
    refreshHealth();
    $("settingsModal").showModal();
  });
  $("closeSettings").addEventListener("click", () => $("settingsModal").close());
  $("settingsModal").addEventListener("click", (e) => {
    if (e.target === $("settingsModal")) $("settingsModal").close();
  });
  document.querySelectorAll("[data-lab]").forEach((b) => b.addEventListener("click", () => runLab(b.dataset.lab)));
  $("clearAll").addEventListener("click", () => {
    state.conversations = [];
    state.activeId = null;
    save();
    $("settingsModal").close();
    renderAll();
    toast("Todas as conversas foram apagadas");
  });
}

/* ======================================================================
   Start
   ====================================================================== */

buildStatic();
bindEvents();
applySettings();
setMode(state.mode);
renderAll();
updateComposer();
refreshHealth();
setInterval(refreshHealth, 10000);
setInterval(updateSessionAge, 30000);
