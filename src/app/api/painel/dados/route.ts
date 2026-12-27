// Números agregados do painel (visitas, botões, formulário e contatos).
import { db } from '@/lib/painel/db';
import { json, protegida } from '@/lib/painel/sessao';

export const dynamic = 'force-dynamic';
const TZ = 'America/Recife';
const AGRUPA: Record<string, string> = { hora: 'hour', dia: 'day', semana: 'week', mes: 'month', ano: 'year' };
const W = `ts >= $1 AND ts < $2 AND (NOT interno OR $3::boolean)`;
const WL = `ts >= $1 AND ts < $2 AND status <> 'teste'`;

const RESUMO = `
  SELECT
    count(*) FILTER (WHERE tipo='view')                           AS visualizacoes,
    count(DISTINCT visitante) FILTER (WHERE tipo='view')          AS visitantes,
    count(DISTINCT visitante) FILTER (WHERE tipo='view' AND novo) AS novos,
    count(DISTINCT sessao) FILTER (WHERE tipo='view')             AS visitas,
    count(*) FILTER (WHERE tipo='clique')                         AS cliques,
    count(DISTINCT visitante) FILTER (WHERE tipo='clique')        AS pessoas_clicaram,
    count(DISTINCT sessao) FILTER (WHERE tipo='clique')           AS visitas_abriram,
    count(DISTINCT sessao) FILTER (WHERE tipo='inicio')           AS visitas_iniciaram,
    count(DISTINCT sessao) FILTER (WHERE tipo='lead')             AS visitas_enviaram,
    (SELECT round(avg(LEAST(t, 1800))) FROM (
       SELECT max(valor) t FROM eventos WHERE tipo='tempo' AND ${W} GROUP BY sessao) x) AS tempo_medio
  FROM eventos WHERE ${W}`;
const RESUMO_LEADS = `
  SELECT count(*) AS leads, count(*) FILTER (WHERE status='cliente') AS clientes,
         count(*) FILTER (WHERE origem='Google Ads') AS leads_google,
         count(DISTINCT telefone) AS pessoas_contato,
         coalesce(sum(valor) FILTER (WHERE status='cliente'), 0)::float8 AS honorarios,
         count(valor) FILTER (WHERE status='cliente') AS com_valor,
         count(respondido_em) AS respondidos,
         (percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM respondido_em - ts)))::float8 AS tempo_retorno
  FROM leads WHERE ${WL}`;

export const GET = protegida(async (req) => {
  const p = req.nextUrl.searchParams;
  const data = (k: string) => new Date(p.get(k) ?? '');
  const ini = data('ini'), fim = data('fim'), antIniP = data('antIni'), antFimP = data('antFim');
  if (isNaN(+ini) || isNaN(+fim) || fim <= ini) return json({ erro: 'Período inválido.' }, 400);
  const unidade = AGRUPA[p.get('agrupar') ?? ''] ?? 'day';
  const internos = p.get('internos') === '1';

  // Comparação: o mesmo número de dias logo antes; o relatório mensal manda o mês anterior.
  const usaAnt = !isNaN(+antIniP) && !isNaN(+antFimP) && antFimP > antIniP;
  const L = [ini, fim];
  const Lant = usaAnt ? [antIniP, antFimP] : [new Date(+ini - (+fim - +ini)), ini];
  const P = [...L, internos], Pant = [...Lant, internos];

  const pool = await db();
  const q = (sql: string, params: unknown[] = P) => pool.query(sql, params).then((r) => r.rows);
  const porVisitante = (coluna: string, limite: number) =>
    q(`SELECT ${coluna} AS nome, count(DISTINCT visitante) AS visitantes FROM eventos
       WHERE tipo='view' AND ${W} GROUP BY 1 ORDER BY 2 DESC LIMIT ${limite}`);
  const leadsPor = (coluna: string, filtro = '') =>
    q(`SELECT coalesce(nullif(${coluna},''),'(não informado)') AS nome, count(*) AS n FROM leads WHERE ${WL} ${filtro} GROUP BY 1 ORDER BY 2 DESC LIMIT 15`, L);
  const cliques = (params: unknown[]) =>
    q(`SELECT alvo, count(*) AS cliques, count(DISTINCT visitante) AS pessoas
       FROM eventos WHERE tipo='clique' AND ${W} GROUP BY alvo ORDER BY cliques DESC`, params);

  const [resumo, anterior, contatos, contatosAnt, serie, leadsSerie, links, linksAnt, linksSerie, origens, dispositivos, cidades, horas, rolagem, leadsServico, leadsStatus, leadsOrigem, leadsBotao, leadsMotivo, leadsDdd, leadsHoras, leadsMes, palavras, primeiro] = await Promise.all([
    q(RESUMO), q(RESUMO, Pant), q(RESUMO_LEADS, L), q(RESUMO_LEADS, Lant),
    q(`SELECT to_char(date_trunc($4, ts AT TIME ZONE '${TZ}'), 'YYYY-MM-DD"T"HH24') AS p,
              count(*) FILTER (WHERE tipo='view') AS visualizacoes,
              count(DISTINCT visitante) FILTER (WHERE tipo='view') AS visitantes,
              count(*) FILTER (WHERE tipo='clique') AS cliques
       FROM eventos WHERE ${W} GROUP BY 1 ORDER BY 1`, [...P, unidade]),
    q(`SELECT to_char(date_trunc($3, ts AT TIME ZONE '${TZ}'), 'YYYY-MM-DD"T"HH24') AS p, count(*) AS n
       FROM leads WHERE ${WL} GROUP BY 1 ORDER BY 1`, [...L, unidade]),
    cliques(P), cliques(Pant),
    q(`SELECT to_char(date_trunc($4, ts AT TIME ZONE '${TZ}'), 'YYYY-MM-DD"T"HH24') AS p, alvo, count(*) AS cliques
       FROM eventos WHERE tipo='clique' AND ${W} GROUP BY 1, 2 ORDER BY 1`, [...P, unidade]),
    q(`SELECT origem, count(DISTINCT visitante) FILTER (WHERE tipo='view') AS visitantes,
              count(*) FILTER (WHERE tipo='clique') AS cliques
       FROM eventos WHERE ${W} GROUP BY origem ORDER BY visitantes DESC LIMIT 12`),
    porVisitante('dispositivo', 5),
    q(`SELECT coalesce(cidade,'Não identificada') AS cidade, estado, count(DISTINCT visitante) AS visitantes
       FROM eventos WHERE tipo='view' AND ${W} GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 15`),
    q(`SELECT extract(dow FROM ts AT TIME ZONE '${TZ}')::int AS dia, extract(hour FROM ts AT TIME ZONE '${TZ}')::int AS hora, count(*)::int AS n
       FROM eventos WHERE tipo='view' AND ${W} GROUP BY 1, 2`),
    q(`SELECT max(valor) AS v FROM eventos WHERE tipo='rolagem' AND ${W} GROUP BY sessao`),
    q(`SELECT servico AS nome, count(*) AS n, count(*) FILTER (WHERE status='cliente') AS clientes
       FROM leads WHERE ${WL} GROUP BY 1 ORDER BY 2 DESC LIMIT 15`, L),
    leadsPor('status'), leadsPor('origem', 'AND NOT importado'), leadsPor('cta_origin', 'AND NOT importado'),
    leadsPor('motivo', "AND status='perdido' AND motivo IS NOT NULL"),
    // quem digitou +55 teve o número cortado pela máscara do formulário (5555 + DDD + 9...): o DDD certo vem depois
    q(`SELECT coalesce(substring(telefone FROM '^5555(?!9[6-9])([1-9][1-9])9[0-9]{6}$'), substring(telefone FROM 3 FOR 2)) AS ddd, count(*) AS n, count(*) FILTER (WHERE status='cliente') AS clientes
       FROM leads WHERE ${WL} AND telefone ~ '^55[1-9][0-9]{9,10}$' GROUP BY 1`, L),
    q(`SELECT extract(dow FROM ts AT TIME ZONE '${TZ}')::int AS dia, extract(hour FROM ts AT TIME ZONE '${TZ}')::int AS hora, count(*)::int AS n
       FROM leads WHERE ${WL} GROUP BY 1, 2`, L),
    // mês a mês: histórico inteiro, não depende do período escolhido
    q(`SELECT to_char(ts AT TIME ZONE '${TZ}', 'YYYY-MM') AS mes, count(*) AS n, count(*) FILTER (WHERE status='cliente') AS clientes,
              coalesce(sum(valor) FILTER (WHERE status='cliente'), 0)::float8 AS honorarios
       FROM leads WHERE status <> 'teste' GROUP BY 1 ORDER BY 1 DESC LIMIT 13`, []),
    q(`SELECT lower(utm_term) AS nome, count(DISTINCT sessao) FILTER (WHERE tipo='view') AS visitas, count(DISTINCT sessao) FILTER (WHERE tipo='lead') AS contatos
       FROM eventos WHERE utm_term IS NOT NULL AND ${W} GROUP BY 1 ORDER BY 2 DESC LIMIT 15`),
    q(`SELECT least((SELECT min(ts) FROM eventos), (SELECT min(ts) FROM leads WHERE NOT importado)) AS primeiro, (SELECT min(ts) FROM leads) AS contato`, []),
  ]);

  const faixas: Record<number, number> = { 25: 0, 50: 0, 75: 0, 100: 0 };
  for (const r of rolagem) for (const f of [25, 50, 75, 100]) if (r.v >= f) faixas[f]++;

  return json({
    resumo: { ...resumo[0], ...contatos[0] }, anterior: { ...anterior[0], ...contatosAnt[0] },
    serie, leadsSerie, links, linksAnt, linksSerie, origens, dispositivos, cidades, horas,
    rolagem: { sessoes: rolagem.length, faixas }, leadsServico, leadsStatus, leadsOrigem, leadsBotao,
    leadsMotivo, leadsDdd, leadsHoras, leadsMes, palavras,
    primeiroEvento: primeiro[0].primeiro, primeiroContato: primeiro[0].contato,
  });
});
