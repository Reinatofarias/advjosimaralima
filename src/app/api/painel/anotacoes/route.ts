import { db } from '@/lib/painel/db';
import { json, protegida } from '@/lib/painel/sessao';

export const dynamic = 'force-dynamic';
const DIA = /^\d{4}-\d{2}-\d{2}$/;

export const GET = protegida(async (req) => {
  const ini = req.nextUrl.searchParams.get('ini') ?? '', fim = req.nextUrl.searchParams.get('fim') ?? '';
  if (!DIA.test(ini) || !DIA.test(fim)) return json({ erro: 'Período inválido.' }, 400);
  const { rows } = await (await db()).query(
    `SELECT id, to_char(dia,'YYYY-MM-DD') AS dia, texto FROM anotacoes WHERE dia BETWEEN $1 AND $2 ORDER BY dia, id`, [ini, fim]);
  return json({ anotacoes: rows });
});

export const POST = protegida(async (req) => {
  const c = await req.json().catch(() => null);
  const texto = String(c?.texto ?? '').trim().slice(0, 140);
  if (!DIA.test(c?.dia ?? '') || !texto) return json({ erro: 'Informe a data e o texto.' }, 400);
  await (await db()).query('INSERT INTO anotacoes (dia, texto) VALUES ($1, $2)', [c.dia, texto]);
  return json({ ok: true });
});

export const DELETE = protegida(async (req) => {
  const id = Number(req.nextUrl.searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id < 1) return json({ erro: 'Anotação inválida.' }, 400);
  await (await db()).query('DELETE FROM anotacoes WHERE id = $1', [id]);
  return json({ ok: true });
});
