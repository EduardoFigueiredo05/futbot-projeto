/**
 * Mascote do FutBot: um tucano comentarista desenhado em SVG puro.
 * Estados (classes CSS no wrapper .mascot):
 *   - padrão  : respira e pisca
 *   - is-thinking : olhos para cima + bola girando (aguardando a IA)
 *   - is-talking  : bico abre e fecha (narração por voz)
 *   - is-sad      : sobrancelha caída (quando dá erro)
 */
let uid = 0;

export function mascotSVG() {
  const id = `m${++uid}`;
  return `
<svg class="mascot-svg" viewBox="0 0 200 200" aria-hidden="true">
  <defs>
    <linearGradient id="${id}-beak" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE14D"/>
      <stop offset=".45" stop-color="#FFA21F"/>
      <stop offset="1" stop-color="#F0520A"/>
    </linearGradient>
    <linearGradient id="${id}-shirt" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1E8A4A"/>
      <stop offset="1" stop-color="#0E5A2E"/>
    </linearGradient>
    <radialGradient id="${id}-head" cx=".4" cy=".35" r=".75">
      <stop offset="0" stop-color="#3A3A44"/>
      <stop offset="1" stop-color="#141418"/>
    </radialGradient>
  </defs>

  <g class="m-body">
    <!-- camisa -->
    <path d="M34 204 C38 166 62 148 98 148 C134 148 160 166 166 204 Z" fill="url(#${id}-shirt)"/>
    <path d="M78 150 L98 176 L118 150" fill="none" stroke="#F5C842" stroke-width="6" stroke-linejoin="round"/>
    <path d="M70 154 L98 188 L126 154" fill="none" stroke="#0A4A24" stroke-width="2" opacity=".5"/>
    <circle cx="136" cy="178" r="8" fill="#F5C842"/>
    <path d="M136 172 l2 4 4 .5 -3 3 .8 4 -3.8 -2 -3.8 2 .8 -4 -3 -3 4 -.5z" fill="#0E5A2E"/>

    <g class="m-head">
      <!-- topete -->
      <path d="M70 52 C66 34 80 24 92 30 C90 20 104 16 110 28 C114 24 122 28 120 38 Z" fill="#141418"/>
      <!-- cabeça -->
      <ellipse cx="92" cy="98" rx="50" ry="54" fill="url(#${id}-head)"/>
      <!-- papo claro -->
      <path d="M58 112 C60 140 84 154 106 148 C120 144 124 128 118 116 C104 122 76 122 58 112 Z" fill="#FFF4CC"/>
      <path d="M62 118 C70 132 88 140 104 138" fill="none" stroke="#F5C842" stroke-width="4" opacity=".7"/>

      <!-- olho do fundo -->
      <circle cx="64" cy="88" r="12" fill="#5BC8F5"/>
      <circle cx="64" cy="88" r="7.5" fill="#fff"/>
      <circle class="m-pupil" cx="66" cy="88" r="4" fill="#111"/>

      <!-- olho da frente -->
      <circle cx="104" cy="86" r="17" fill="#5BC8F5"/>
      <circle cx="104" cy="86" r="11" fill="#fff"/>
      <g class="m-pupil">
        <circle cx="107" cy="86" r="6" fill="#111"/>
        <circle cx="109.5" cy="83.5" r="2" fill="#fff"/>
      </g>
      <!-- pálpebras (piscar) -->
      <ellipse class="m-lid" cx="104" cy="86" rx="12" ry="12" fill="#26262e"/>
      <ellipse class="m-lid" cx="64" cy="88" rx="8.5" ry="8.5" fill="#26262e"/>

      <!-- óculos -->
      <g fill="rgba(255,255,255,.12)" stroke="#0B0B0E" stroke-width="4">
        <circle cx="104" cy="86" r="20"/>
        <circle cx="64" cy="88" r="15"/>
      </g>
      <path d="M79 86 C83 82 86 82 85 84" fill="none" stroke="#0B0B0E" stroke-width="4" stroke-linecap="round"/>
      <path d="M95 74 l7 -4" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>

      <!-- sobrancelha -->
      <path class="m-brow" d="M88 60 C98 54 112 54 120 60" fill="none" stroke="#0B0B0E" stroke-width="5" stroke-linecap="round"/>

      <!-- bico -->
      <g class="m-beak">
        <path class="m-beak-lower" d="M118 112 C140 110 166 110 184 116 C170 130 140 134 120 126 Z" fill="#E6470A"/>
        <path d="M116 80 C146 70 182 80 194 106 C192 112 186 114 180 112 C160 106 140 106 118 112 C110 104 110 88 116 80 Z" fill="url(#${id}-beak)"/>
        <path d="M120 84 C146 76 172 82 186 96" fill="none" stroke="#FFF3A6" stroke-width="3" stroke-linecap="round" opacity=".7"/>
        <path d="M180 112 C186 114 192 112 194 106 C196 112 194 118 188 120 Z" fill="#1a1a1a"/>
        <path d="M118 112 C140 106 162 106 182 112" fill="none" stroke="#B83A06" stroke-width="2" opacity=".6"/>
      </g>
    </g>
  </g>
</svg>`;
}

/**
 * Cria o mascote (o GIF do tucano, sem fundo) pronto para o DOM.
 * Duas imagens empilhadas:
 *   - tucano.png            : quadro parado (padrão)
 *   - tucano-animado.webp   : animação (falando / joinha / piscadinha),
 *                             exibida no "No ar" da tela inicial e durante a narração
 * Se a imagem não carregar, cai para o tucano desenhado em SVG acima.
 */
export function createMascot(size = "md", { badge = "", animated = false } = {}) {
  const el = document.createElement("div");
  el.className = `mascot mascot-${size}${animated ? " is-animated" : ""}`;
  el.innerHTML = `
    <img class="mascot-still" src="assets/tucano.png" alt="" draggable="false" />
    <img class="mascot-anim" src="assets/tucano-animado.webp" alt="" draggable="false" />
    <span class="mascot-ball" aria-hidden="true"></span>
    ${badge ? `<span class="mascot-badge">${badge}</span>` : ""}`;

  const anim = el.querySelector(".mascot-anim");
  anim.addEventListener("error", () => {
    if (!anim.src.endsWith(".gif")) anim.src = "assets/tucano-animado.gif";
  }, { once: false });
  el.querySelector(".mascot-still").addEventListener("error", () => {
    el.classList.add("is-fallback");
    el.innerHTML = `<div class="mascot-ring">${mascotSVG()}</div>`;
  }, { once: true });
  return el;
}

/** Liga/desliga a animação de "falando" em mascotes específicos. */
export function setTalking(elements, on) {
  elements.filter(Boolean).forEach((m) => m.classList.toggle("is-talking", on));
}

/** Para a fala de todos os mascotes da página. */
export function stopAllTalking() {
  document.querySelectorAll(".mascot.is-talking").forEach((m) => m.classList.remove("is-talking"));
}
