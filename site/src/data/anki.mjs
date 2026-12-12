// Mazos de Anki a partir de las tablas "Pregunta | Respuesta" de las tarjetas de repaso (los .md de la raíz son la fuente).
// Formato: TSV (tabuladores) que Anki importa tal cual (Archivo > Importar), con GUID estable: reimportar actualiza
// las tarjetas en lugar de duplicarlas. Etiquetas: bloque, unidad y apartado.
// Columnas: Frente, Reverso, Etiquetas, Mazo, Id. Frente y Reverso van primero para que, aunque una versión antigua de
// Anki ignore las directivas #, los dos primeros campos sigan siendo los de la tarjeta (el Id nunca acaba en el frente).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { sections } from './catalog.mjs';

const ROOT = path.resolve(process.cwd(), '..');
const tag = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Markdown en línea de las celdas → HTML mínimo (código y negrita)
const inline = (s) => esc(s.trim()).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\\\|/g, '|').replace(/\t/g, ' ');

export function cardsOf(section, unit) {
  const file = path.join(ROOT, section.dir, unit.dir, `${unit.slug}_Tarjetas.md`);
  const lines = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const cards = [];
  let block = '';
  for (const line of lines) {
    const h = line.match(/^##\s+(?:\d+\.\s*)?(.+)$/);
    if (h) { block = h[1].trim(); continue; }
    if (!line.startsWith('|')) continue;
    const cells = line.replace(/^\||\|\s*$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
    if (cells.length < 2 || cells[0] === 'Pregunta' || /^:?-+:?$/.test(cells[0])) continue;
    cards.push({ q: cells[0], a: cells.slice(1).join(' | '), block });
  }
  return cards;
}

export function deckOf(units) {
  const out = ['#separator:tab', '#html:true', '#guid column:5', '#tags column:3', '#deck column:4', '#columns:Frente\tReverso\tEtiquetas\tMazo\tId'];
  for (const { section, unit } of units) {
    for (const c of cardsOf(section, unit)) {
      const guid = createHash('sha1').update(`networking|${unit.id}|${c.q}`).digest('base64').slice(0, 10).replace(/[+/]/g, 'x');
      out.push([inline(c.q), inline(c.a), ['Networking', tag(section.title), tag(unit.title), tag(c.block)].join(' '), `Networking::${section.title}::${unit.title}`, guid].join('\t'));
    }
  }
  return out.join('\n') + '\n';
}

export const allUnits = sections.flatMap((section) => section.units.map((unit) => ({ section, unit })));
