/**
 * Conteúdo fixo da interface: especialidades (modos), cards da tela
 * inicial e sugestões. Cada modo corresponde a um valor aceito pela API
 * no campo "mode" (ver backend/app/schemas.py).
 */

// Ícones em SVG (traço), reaproveitados em vários lugares.
export const ICONS = {
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l3 2.2-1.1 3.6h-3.8L9 9.7z"/><path d="M12 7.5V3.2M15 9.7l4-1.3M13.9 13.3l2.5 3.4M10.1 13.3l-2.5 3.4M9 9.7L5 8.4"/>',
  tactic: '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h5a3 3 0 0 1 0 6h-2a3 3 0 0 0 0 6h5"/><path d="M16 4l2 2-2 2"/>',
  whistle: '<path d="M3 11a5 5 0 1 0 9.6 2H21V9h-8.4A5 5 0 0 0 3 11z"/><circle cx="8" cy="11" r="1.5"/><path d="M12 6V3"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  scout: '<path d="M12 20a8 8 0 1 1 8-8"/><path d="M12 12l5-5"/><circle cx="12" cy="12" r="1.5"/><path d="M16 20l2 2 4-4"/>',
  megaphone: '<path d="M3 10v4h4l7 5V5L7 10z"/><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11"/>',
  var: '<rect x="3" y="5" width="13" height="14" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  speaker: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  redo: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>',
  up: '<path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 0 1 3 2l-1 4h6a2 2 0 0 1 2 2.3l-1.4 7A2 2 0 0 1 17.6 20H7"/>',
  down: '<path d="M7 13V4H4v9zM7 13l4 8a2 2 0 0 0 3-2l-1-4h6a2 2 0 0 0 2-2.3l-1.4-7A2 2 0 0 0 17.6 4H7"/>',
  export: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  projector: '<rect x="2" y="7" width="20" height="10" rx="2"/><circle cx="15" cy="12" r="3"/><path d="M6 17v3M18 17v3M6 11h3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  flask: '<path d="M9 3h6M10 3v6l-5.5 9.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7.5 15h9"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  card: '<rect x="7" y="3" width="10" height="16" rx="2" transform="rotate(12 12 11)"/>',
};

export function icon(name, size = 18) {
  return `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}

export const MODES = {
  geral: { label: "Arena Central", short: "Geral", icon: "ball", desc: "Conversa livre sobre futebol" },
  tatica: { label: "Análise Tática", short: "Tático", icon: "tactic", desc: "Sistemas, funções e prancheta" },
  arbitragem: { label: "Central do Apito / VAR", short: "Regras & VAR", icon: "whistle", desc: "Regras da IFAB e protocolo do VAR" },
  historia: { label: "Enciclopédia & Copas", short: "História", icon: "trophy", desc: "Copas, clubes e evolução do jogo" },
  scout: { label: "Scout de Atletas", short: "Scout", icon: "scout", desc: "Perfis de posição e avaliação" },
  resenha: { label: "Resenha & Curiosidades", short: "Resenha", icon: "megaphone", desc: "Histórias, origens e mitos" },
};

export const HOME_CARDS = [
  {
    mode: "arbitragem", icon: "ball", tag: "Livro de regras", title: "Regras & Impedimento",
    prompt: "Como funciona a regra do impedimento e quando ele não é marcado?", cta: "Debater agora",
  },
  {
    mode: "tatica", icon: "tactic", tag: "Prancheta", title: "Táticas & Formações",
    prompt: "Explique a variação tática do 4-3-3 para o 3-2-4-1 com a bola", cta: "Ver na prancheta",
  },
  {
    mode: "historia", icon: "trophy", tag: "Acervo das Copas", title: "História das Copas",
    prompt: "Por que a seleção brasileira de 1970 é considerada uma das maiores da história?", cta: "Abrir arquivo",
  },
  {
    mode: "scout", icon: "scout", tag: "Scout", title: "Jogadores & Scout",
    prompt: "Quais características definem um bom volante moderno?", cta: "Gerar perfil",
  },
  {
    mode: "arbitragem", icon: "var", tag: "Protocolo IFAB", title: "Arbitragem & VAR",
    prompt: "Em quais tipos de lance o VAR pode intervir?", cta: "Consultar livro",
  },
  {
    mode: "resenha", icon: "megaphone", tag: "Resenha & mitos", title: "Curiosidades da Bola",
    prompt: "De onde vem o nome 'gol olímpico' para o gol direto de escanteio?", cta: "Ouvir história",
  },
];

export const QUICK_PROMPTS = [
  { icon: "ball", text: "Pênalti ou segue o jogo?", prompt: "Quando um toque de mão dentro da área é pênalti?", mode: "arbitragem" },
  { icon: "tactic", text: "Tiki-taka vs Gegenpressing", prompt: "Qual a diferença entre o tiki-taka e o gegenpressing?", mode: "tatica" },
  { icon: "spark", text: "Como funciona o xG?", prompt: "O que é xG (gols esperados) e como ele é usado?", mode: "scout" },
];

export const TRENDING = [
  { text: "Linha de 5 vs 4-4-2", prompt: "Como uma linha de 5 defensores se compara a um 4-4-2?", mode: "tatica" },
  { text: "Lei da vantagem", prompt: "Como funciona a lei da vantagem no futebol?", mode: "arbitragem" },
  { text: "Origem do futebol", prompt: "Como e onde surgiu o futebol moderno?", mode: "historia" },
];

export const THINKING_LINES = [
  "Consultando o livro de regras…",
  "Desenhando na prancheta…",
  "Revendo o lance no VAR…",
  "Aquecendo a voz do comentarista…",
  "Organizando a resposta…",
];

export const CATEGORY_LABELS = {
  regra: "Regra", historia: "História", tatica: "Tática", curiosidade: "Curiosidade",
  jogador: "Jogador", time: "Time", fora_de_escopo: "Fora de escopo",
};
