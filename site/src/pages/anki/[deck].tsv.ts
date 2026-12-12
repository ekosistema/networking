import type { APIRoute, GetStaticPaths } from 'astro';
import { allUnits, deckOf } from '../../data/anki.mjs';

// /anki/<unidad>.tsv (una unidad) y /anki/todas.tsv (las ocho): ficheros para Archivo > Importar de Anki.
export const getStaticPaths = (() => [
  { params: { deck: 'todas' }, props: { units: allUnits } },
  ...allUnits.map((u) => ({ params: { deck: u.unit.id }, props: { units: [u] } })),
]) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(deckOf(props.units), { headers: { 'Content-Type': 'text/tab-separated-values; charset=utf-8' } });
