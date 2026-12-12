// Plugin de rehype: da forma visual a los patrones editoriales del Markdown sin tocar las fuentes.
// Los .md siguen siendo Markdown puro; aquí solo se añaden clases y envoltorios que el CSS (content.css) pinta.
//
//   > **En una frase.** …        → llamada destacada (lead)
//   > **Cómo usarlo.** …         → llamada informativa
//   **La intuición.** / **Lo formal.** / **Un ejemplo.**                → tarjetas de concepto
//   **Enunciado.** / **Se pide.** / **Solución.** / **Rúbrica…**       → bloques de caso práctico
//   **Objetivo.** / **Pasos.** / **Qué debes observar.** / **Ampliación.** → bloques de laboratorio
//   **Error típico.** / ## Errores típicos                             → panel de avisos
//   tablas                                                              → contenedor con scroll
//   preguntas numeradas de la autoevaluación                            → tarjetas de pregunta
//   claves de la autoevaluación / **Solución.** de los casos / tarjetas → respuestas ocultas en una tarjeta desplegable
//     (primero se piensa, después se mira; sin JavaScript funciona igual porque es <details>)

const text = (n) => (n.type === 'text' ? n.value : (n.children ?? []).map(text).join(''));
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const el = (tagName, className, children) => ({ type: 'element', tagName, properties: { className }, children });
const cls = (n) => [].concat(n.properties?.className ?? []);
const addClass = (n, ...c) => { n.properties ??= {}; n.properties.className = [...cls(n), ...c]; };

const CALLOUTS = [
  [/^en una frase/, 'lead'],
  [/^(como usar|para que sirve|por que existe|alcance)/, 'info'],
  [/^nota de vigencia/, 'warn'],
  [/^aviso/, 'warn'],
  [/^vease tambien/, 'see'],
];

const LABELS = {
  'la-intuicion': 'intuicion', 'lo-formal': 'formal', 'un-ejemplo': 'ejemplo',
  'enunciado': 'enunciado', 'se-pide': 'sepide', 'solucion': 'solucion', 'rubrica-10-puntos': 'rubrica',
  'objetivo': 'objetivo', 'pasos': 'pasos', 'que-debes-observar': 'observar', 'ampliacion': 'ampliacion',
  'error-tipico': 'error', 'errores-tipicos': 'error',
};

function label(node) {
  if (node.type !== 'element' || node.tagName !== 'p') return null;
  const first = node.children?.find((c) => !(c.type === 'text' && !c.value.trim()));
  if (!first || first.type !== 'element' || first.tagName !== 'strong') return null;
  return LABELS[norm(text(first))] ?? null;
}

const isHeading = (n) =>
  n.type === 'element' &&
  (/^h[1-6]$/.test(n.tagName) || (n.tagName === 'div' && cls(n).includes('sl-heading-wrapper')));
const headingLevel = (n) => {
  if (!isHeading(n)) return 0;
  const h = /^h[1-6]$/.test(n.tagName) ? n : n.children.find((c) => c.type === 'element' && /^h[1-6]$/.test(c.tagName));
  return h ? Number(h.tagName[1]) : 0;
};
const headingText = (n) => text(n);
const elements = (n) => (n.children ?? []).filter((c) => c.type === 'element');

/** Tarjeta desplegable: la respuesta queda oculta hasta que se abre. */
const answer = (className, summary, children) =>
  el('details', ['solution', ...className], [el('summary', [], [{ type: 'text', value: summary }]), el('div', ['solution-body'], children)]);

const findStrong = (nodes) => {
  for (const n of nodes) {
    if (n.type !== 'element') continue;
    if (n.tagName === 'strong') return n;
    const inner = findStrong(n.children ?? []);
    if (inner) return inner;
  }
  return null;
};

/** Autoevaluación: pasa cada clave de "Claves y explicaciones" a una tarjeta bajo su pregunta y quita esa sección. */
function hideQuizKeys(tree) {
  const kids = tree.children;
  const start = kids.findIndex((n) => headingLevel(n) === 2 && norm(headingText(n)).startsWith('claves'));
  if (start < 0) return;
  let end = start + 1;
  while (end < kids.length && !isHeading(kids[end])) end++;
  const list = kids.slice(start + 1, end).find((n) => n.type === 'element' && n.tagName === 'ol');
  if (!list) return;
  const first = Number(list.properties?.start ?? 1);
  const keys = new Map(elements(list).filter((c) => c.tagName === 'li').map((li, i) => [first + i, li.children]));

  const out = [];
  kids.splice(start, end - start);
  for (let i = 0; i < kids.length; i++) {
    const n = kids[i];
    out.push(n);
    if (n.type !== 'element' || !cls(n).includes('quiz-q')) continue;
    const num = Number(text(n.children.find((c) => c.type === 'element' && c.tagName === 'strong')).replace('.', ''));
    const key = keys.get(num);
    if (!key) continue;
    const next = kids.slice(i + 1).find((c) => c.type === 'element');
    if (next && cls(next).includes('quiz-opts')) { out.push(...kids.slice(i + 1, kids.indexOf(next) + 1)); i = kids.indexOf(next); }
    const card = answer(['quiz-answer'], 'Ver la respuesta y su explicación', key);
    // La letra correcta (primer texto en negrita de la clave: "b)") la usa el corrector del test en el navegador
    const letter = text(findStrong(key) ?? { type: 'text', value: '' }).trim().match(/^([a-z])\)$/i)?.[1];
    if (letter) card.properties.dataCorrect = letter.toLowerCase();
    out.push(card);
  }
  tree.children = out;
}

/** Tarjetas de repaso: cada respuesta de las tablas "Pregunta | Respuesta" se oculta tras un botón. */
function hideCardAnswers(node) {
  if (node.type !== 'element') return;
  if (node.tagName === 'table') {
    const heads = [];
    const walk = (n) => { if (n.tagName === 'th') heads.push(norm(text(n))); (n.children ?? []).forEach((c) => c.type === 'element' && walk(c)); };
    walk(node);
    if (heads.join() !== 'pregunta,respuesta') return;
    const body = elements(node).find((c) => c.tagName === 'tbody');
    for (const tr of elements(body ?? { children: [] })) {
      const cells = elements(tr);
      if (cells[1]) cells[1].children = [answer(['card-answer'], 'Ver respuesta', cells[1].children)];
    }
    addClass(node, 'flashcards');
    return;
  }
  (node.children ?? []).forEach(hideCardAnswers);
}

export default function rehypeEnhance() {
  return (tree) => {
    const out = [];
    let section = '';
    let block = null; // bloque etiquetado abierto

    let sol = null; // tarjeta desplegable de la solución abierta (la rúbrica va dentro)
    const close = () => { block = null; sol = null; };

    for (const node of tree.children) {
      if (node.type === 'element') {
        // Encabezados: cierran bloque y fijan la sección actual (h2)
        if (isHeading(node)) {
          close();
          if (headingLevel(node) === 2) section = norm(headingText(node));
          out.push(node);
          continue;
        }

        // Llamadas (blockquote con etiqueta en negrita)
        if (node.tagName === 'blockquote') {
          const p = node.children.find((c) => c.type === 'element' && c.tagName === 'p');
          const strong = p?.children.find((c) => c.type === 'element' && c.tagName === 'strong');
          const key = strong ? norm(text(strong)).replace(/-/g, ' ') : '';
          const hit = CALLOUTS.find(([re]) => re.test(key));
          if (hit) addClass(node, 'callout', `callout-${hit[1]}`);
          else if (/telematicas?$|unidad \d/.test(key + ' ' + norm(text(p ?? node)))) addClass(node, 'unit-tag');
          close();
          out.push(node);
          continue;
        }

        // Tablas: contenedor desplazable
        if (node.tagName === 'table') {
          const wrap = el('div', ['table-wrap'], [node]);
          if (block) block.children.push(wrap); else out.push(wrap);
          continue;
        }

        // Preguntas de la autoevaluación: "**12.** enunciado"
        if (node.tagName === 'p') {
          const first = node.children.find((c) => !(c.type === 'text' && !c.value.trim()));
          if (first?.type === 'element' && first.tagName === 'strong' && /^\d+\.$/.test(text(first).trim())) {
            addClass(node, 'quiz-q');
            close();
            out.push(node);
            continue;
          }
        }
        if (node.tagName === 'ul') {
          const prev = [...out].reverse().find((n) => n.type === 'element');
          if (prev && cls(prev).includes('quiz-q')) addClass(node, 'quiz-opts');
        }

        // Bloques etiquetados
        const kind = label(node);
        if (kind) {
          if (kind === 'solucion') {
            sol = answer(['lb', 'lb-solucion'], 'Ver la solución y la rúbrica', [node]);
            sol.children = [sol.children[0], ...sol.children[1].children];
            block = sol;
            out.push(sol);
            continue;
          }
          if (kind === 'rubrica' && sol) {
            block = el('div', ['lb', 'lb-rubrica'], [node]);
            sol.children.push(block);
            continue;
          }
          sol = null;
          block = el('div', ['lb', `lb-${kind}`], [node]);
          out.push(block);
          continue;
        }

        // En la sección de errores típicos, todo va en un panel
        if (section === 'errores-tipicos') {
          if (!block || !cls(block).includes('lb-panel')) { block = el('div', ['lb', 'lb-panel'], []); out.push(block); }
          block.children.push(node);
          continue;
        }

        if (block && !cls(block).includes('lb-panel')) { block.children.push(node); continue; }
      }
      out.push(node);
    }
    tree.children = out;
    hideQuizKeys(tree);
    tree.children.forEach(hideCardAnswers);

    // Marcas por sección para el CSS (listas de "qué te llevas", comprobaciones finales…)
    let sec = '';
    for (const n of tree.children) {
      if (isHeading(n) && headingLevel(n) === 2) sec = norm(headingText(n));
      else if (n.type === 'element' && sec) { n.properties ??= {}; n.properties.dataSec = sec; }
    }
  };
}
