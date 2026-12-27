// Traz os contatos da planilha para o painel. Pode ser repetido: quem já está no painel não duplica, e a situação
// só é atualizada se ninguém mexeu naquele contato pelo painel.
import { db } from '@/lib/painel/db';
import { lerPlanilha } from '@/lib/painel/planilha';
import { json, protegida } from '@/lib/painel/sessao';

export const dynamic = 'force-dynamic';

export const POST = protegida(async (req) => {
  const c = await req.json().catch(() => null);
  if (typeof c?.texto !== 'string' || c.texto.length > 2_000_000) return json({ erro: 'Cole os dados da planilha.' }, 400);
  const lido = lerPlanilha(c.texto);
  if (!lido) return json({ erro: 'Não achei as colunas Data, Nome e Número. Copie a planilha inteira, com o cabeçalho.' }, 400);
  if (lido.contatos.length > 5000) return json({ erro: 'São mais de 5.000 contatos de uma vez.' }, 400);

  const con = await (await db()).connect();
  let novos = 0, atualizados = 0;
  try {
    await con.query('BEGIN');
    for (const l of lido.contatos) {
      const marca = `${l.status}|${l.nota}`;
      // Contato que o próprio site já guardou: mesmo telefone, com no máximo 10 minutos de diferença.
      const { rows } = await con.query(
        `SELECT id FROM leads WHERE id = $1 OR (NOT importado AND telefone = $2 AND abs(extract(epoch FROM ts - $3::timestamptz)) < 600) LIMIT 1`,
        [l.id, l.telefone, l.ts]);
      if (!rows.length) {
        await con.query(
          `INSERT INTO leads (id, ts, nome, telefone, servico, na_planilha, status, nota, importado, da_planilha)
           VALUES ($1,$2,$3,$4,$5,true,$6,$7,true,$8)`, [l.id, l.ts, l.nome, l.telefone, l.servico, l.status, l.nota, marca]);
        novos++;
      } else {
        const r = await con.query(
          `UPDATE leads SET status = $2, nota = $3, da_planilha = $4
           WHERE id = $1 AND status || '|' || nota = coalesce(da_planilha, 'novo|') AND status || '|' || nota <> $4`,
          [rows[0].id, l.status, l.nota, marca]);
        atualizados += r.rowCount ?? 0;
      }
    }
    await con.query('COMMIT');
  } catch (e) {
    await con.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    con.release();
  }
  return json({ lidos: lido.contatos.length, novos, atualizados, ignoradas: lido.ignoradas });
});
