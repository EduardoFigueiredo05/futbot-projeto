/**
 * Prancheta tática: desenha um campo em SVG a partir de uma formação em
 * texto (ex: "4-3-3") vinda do JSON da IA. Quando existe uma variação
 * (ex: "3-2-4-1" com a bola), os jogadores ANIMAM de uma formação para a
 * outra, e quem muda de posição fica destacado em amarelo.
 */
const W = 320;
const H = 200;

/** Converte "4-3-3" em coordenadas [{x,y}] (goleiro + 10 de linha). */
export function formationPositions(formation) {
  const lines = formation.split("-").map(Number);
  const pts = [{ x: 22, y: H / 2 }]; // goleiro
  const x0 = 78;
  const x1 = W - 40;
  lines.forEach((count, i) => {
    const x = lines.length === 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (lines.length - 1);
    for (let j = 0; j < count; j++) {
      const y = ((j + 1) * H) / (count + 1);
      pts.push({ x, y });
    }
  });
  return pts;
}

function pitchMarkup() {
  return `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="6" class="pb-line" fill="none"/>
    <line x1="${W / 2}" y1="1" x2="${W / 2}" y2="${H - 1}" class="pb-line"/>
    <circle cx="${W / 2}" cy="${H / 2}" r="24" class="pb-line" fill="none"/>
    <rect x="1" y="${H / 2 - 45}" width="44" height="90" class="pb-line" fill="none"/>
    <rect x="${W - 45}" y="${H / 2 - 45}" width="44" height="90" class="pb-line" fill="none"/>
    <rect x="1" y="${H / 2 - 20}" width="16" height="40" class="pb-line" fill="none"/>
    <rect x="${W - 17}" y="${H / 2 - 20}" width="16" height="40" class="pb-line" fill="none"/>`;
}

/**
 * Decide qual jogador vai para qual posição na nova formação, movendo
 * cada um o mínimo possível (pares mais próximos primeiro). Assim só
 * quem realmente muda de função aparece se deslocando.
 */
function matchPositions(from, to) {
  const pairs = [];
  for (let i = 1; i < from.length; i++)
    for (let j = 1; j < to.length; j++)
      pairs.push([Math.hypot(from[i].x - to[j].x, (from[i].y - to[j].y) * 1.4), i, j]);
  pairs.sort((a, b) => a[0] - b[0]);
  const result = [to[0]];
  const usedFrom = new Set();
  const usedTo = new Set();
  for (const [, i, j] of pairs) {
    if (usedFrom.has(i) || usedTo.has(j)) continue;
    result[i] = to[j];
    usedFrom.add(i);
    usedTo.add(j);
  }
  return result;
}

export function renderBoard(board) {
  const wrap = document.createElement("div");
  wrap.className = "pboard";
  const from = formationPositions(board.formation);
  const to = board.variant ? matchPositions(from, formationPositions(board.variant)) : null;

  const moved = to ? from.map((p, i) => Math.hypot(p.x - to[i].x, p.y - to[i].y) > 34) : [];

  const trails = to
    ? from
        .map((p, i) =>
          moved[i]
            ? `<line class="pb-trail" x1="${p.x}" y1="${p.y}" x2="${to[i].x}" y2="${to[i].y}"/>`
            : ""
        )
        .join("")
    : "";

  const players = from
    .map(
      (p, i) => `
      <g class="pb-player ${i === 0 ? "is-gk" : ""} ${moved[i] ? "is-moving" : ""}" data-i="${i}"
         style="transform: translate(${p.x}px, ${p.y}px)">
        <circle r="9"/>
        <text y="3.5">${i + 1}</text>
      </g>`
    )
    .join("");

  wrap.innerHTML = `
    <div class="pboard-head">
      <span class="pboard-title">Prancheta interativa</span>
      <span class="pboard-formation">${board.formation}${board.variant ? ` → ${board.variant}` : ""}</span>
      ${
        to
          ? `<div class="pboard-toggle" role="group" aria-label="Fase do jogo">
               <button type="button" class="is-active" data-phase="from">${board.formation}</button>
               <button type="button" data-phase="to">${board.variant}</button>
             </div>`
          : ""
      }
    </div>
    <svg class="pboard-svg" viewBox="0 0 ${W} ${H}" role="img"
         aria-label="Formação ${board.formation}${board.variant ? " variando para " + board.variant : ""}">
      ${pitchMarkup()}
      <g class="pb-trails">${trails}</g>
      ${players}
      <path d="M${W - 14} 12 l8 6 -8 6" class="pb-dir"/>
    </svg>
    ${board.caption ? `<p class="pboard-caption">${escapeHtml(board.caption)}</p>` : ""}
    ${to ? `<p class="pboard-legend"><span class="dot-moving"></span> jogadores que mudam de posição entre as fases</p>` : ""}`;

  if (to) {
    const groups = wrap.querySelectorAll(".pb-player");
    const buttons = wrap.querySelectorAll(".pboard-toggle button");
    const setPhase = (phase) => {
      const pts = phase === "to" ? to : from;
      groups.forEach((g, i) => (g.style.transform = `translate(${pts[i].x}px, ${pts[i].y}px)`));
      buttons.forEach((b) => b.classList.toggle("is-active", b.dataset.phase === phase));
      wrap.classList.toggle("phase-to", phase === "to");
    };
    buttons.forEach((b) => b.addEventListener("click", () => setPhase(b.dataset.phase)));
    // Animação automática uma vez, logo depois que o card aparece.
    setTimeout(() => setPhase("to"), 1400);
  }
  return wrap;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
