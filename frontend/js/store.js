/**
 * Estado da interface: conversas e preferências.
 * Fica salvo no localStorage do navegador (só nesta máquina). O backend
 * continua stateless: a cada pergunta, o histórico é reenviado para a API.
 */
const KEY = "futbot.v2";

const defaults = () => ({
  conversations: [],
  activeId: null,
  mode: "geral",
  settings: { narrator: false, volume: 1, rate: 1.05, projector: false },
});

export const state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const data = JSON.parse(raw);
    return { ...defaults(), ...data, settings: { ...defaults().settings, ...data.settings } };
  } catch {
    return defaults();
  }
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* modo privado ou armazenamento cheio: segue sem salvar */
  }
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function activeConversation() {
  return state.conversations.find((c) => c.id === state.activeId) || null;
}

export function createConversation(mode) {
  const conv = {
    id: uid(),
    title: "Nova conversa",
    mode,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  };
  state.conversations.unshift(conv);
  state.activeId = conv.id;
  save();
  return conv;
}

export function deleteConversation(id) {
  state.conversations = state.conversations.filter((c) => c.id !== id);
  if (state.activeId === id) state.activeId = null;
  save();
}

/**
 * Histórico enviado à API: só perguntas que tiveram resposta com sucesso
 * (mensagens de erro e testes do laboratório ficam de fora). Limitado às
 * últimas 18 mensagens para respeitar o MAX_HISTORY_TURNS do backend.
 */
export function historyFor(conv, beforeIndex = conv.messages.length) {
  const msgs = conv.messages.slice(0, beforeIndex);
  const out = [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const next = msgs[i + 1];
    if (m.role === "user" && next?.role === "assistant") {
      out.push({ role: "user", content: m.content });
      out.push({ role: "assistant", content: next.content });
    }
  }
  return out.slice(-18);
}
