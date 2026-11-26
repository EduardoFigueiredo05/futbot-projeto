/**
 * Voz do comentarista (narração) e ditado por microfone, usando APIs
 * nativas do navegador — nada é enviado para servidores extras.
 *   - Narração: speechSynthesis (funciona no Chrome/Edge do Windows)
 *   - Microfone: SpeechRecognition (Chrome/Edge; precisa de internet)
 */

const synth = window.speechSynthesis;
let ptVoice = null;

function pickVoice() {
  if (!synth) return null;
  const voices = synth.getVoices();
  ptVoice =
    voices.find((v) => v.lang === "pt-BR" && /natural|online/i.test(v.name)) ||
    voices.find((v) => v.lang === "pt-BR") ||
    voices.find((v) => v.lang?.startsWith("pt")) ||
    null;
  return ptVoice;
}
if (synth) {
  pickVoice();
  synth.addEventListener?.("voiceschanged", pickVoice);
}

export const voiceSupported = Boolean(synth);

export function speak(text, { volume = 1, rate = 1.05, onStart, onEnd } = {}) {
  if (!synth) return;
  synth.cancel();
  const clean = text.replace(/\*\*/g, "").replace(/^- /gm, "").slice(0, 1200);
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = "pt-BR";
  u.voice = ptVoice || pickVoice();
  u.volume = volume;
  u.rate = rate;
  u.pitch = 1.05;
  u.onstart = () => onStart?.();
  const finish = () => onEnd?.();
  u.onend = finish;
  u.onerror = finish;
  synth.speak(u);
}

export function stopSpeaking() {
  synth?.cancel();
}

export function isSpeaking() {
  return Boolean(synth?.speaking);
}

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const micSupported = Boolean(Recognition);

export function listen({ onText, onEnd, onError }) {
  if (!Recognition) return null;
  const rec = new Recognition();
  rec.lang = "pt-BR";
  rec.interimResults = true;
  rec.onresult = (e) => {
    const text = Array.from(e.results).map((r) => r[0].transcript).join("");
    onText(text, e.results[e.results.length - 1].isFinal);
  };
  rec.onerror = (e) => onError?.(e.error);
  rec.onend = () => onEnd?.();
  rec.start();
  return rec;
}
