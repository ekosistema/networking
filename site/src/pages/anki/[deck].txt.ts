import type { APIRoute, GetStaticPaths } from 'astro';
import { allUnits, deckOf } from '../../data/anki.mjs';

// /anki/<unidad>.txt (una unidad) y /anki/todas.txt (las ocho): ficheros para Archivo > Importar de Anki.
export const getStaticPaths = (() => [
  { params: { deck: 'todas' }, props: { units: allUnits } },
  ...allUnits.map((u) => ({ params: { deck: u.unit.id }, props: { units: [u] } })),
]) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(deckOf(props.units), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
