import { Pool } from 'pg';

// Banco do painel (Neon). As tabelas são criadas na primeira chamada.
let pool: Pool | null = null;
let pronto: Promise<unknown> | null = null;

export const urlBanco = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
export const temBanco = () => Boolean(urlBanco());

const TABELAS = `
  SELECT pg_advisory_xact_lock(57835);

  -- visitas e ações na página, sem dados pessoais
  CREATE TABLE IF NOT EXISTS eventos (
    id           bigserial PRIMARY KEY,
    ts           timestamptz NOT NULL DEFAULT now(),
    tipo         text NOT NULL,          -- view | clique | inicio | lead | tempo | rolagem
    alvo         text,                   -- botão que abriu o formulário (cta_origin)
    valor        integer,                -- segundos (tempo) ou % (rolagem)
    visitante    text,
    sessao       text,
    novo         boolean,
    pagina       text,
    origem       text,
    ref_host     text,
    utm_source   text,
    utm_medium   text,
    utm_campaign text,
    utm_content  text,
    dispositivo  text,
    so           text,
    navegador    text,
    pais         text,
    estado       text,
    cidade       text,
    interno      boolean NOT NULL DEFAULT false
  );
  CREATE INDEX IF NOT EXISTS eventos_ts_idx   ON eventos (ts);
  CREATE INDEX IF NOT EXISTS eventos_tipo_idx ON eventos (tipo, ts);

  -- contatos do formulário (cópia do que vai para a planilha)
  CREATE TABLE IF NOT EXISTS leads (
    id           uuid PRIMARY KEY,
    ts           timestamptz NOT NULL DEFAULT now(),
    nome         text NOT NULL,
    telefone     text NOT NULL,
    servico      text NOT NULL,
    perfil       text,
    cta_origin   text,
    origem       text,
    utm_source   text,
    utm_medium   text,
    utm_campaign text,
    utm_term     text,
    na_planilha  boolean NOT NULL,
    status       text NOT NULL DEFAULT 'novo',
    nota         text NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS leads_ts_idx ON leads (ts);
  -- contatos trazidos da planilha: da_planilha guarda a situação e a observação da última importação
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS importado boolean NOT NULL DEFAULT false;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS da_planilha text;
  -- honorários de quem virou cliente, motivo de quem não fechou e quando o contato saiu de "novo"
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS valor numeric(12,2);
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS motivo text;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS respondido_em timestamptz;
  -- palavra do Google Ads que trouxe a visita (vem no link do anúncio)
  ALTER TABLE eventos ADD COLUMN IF NOT EXISTS utm_term text;

  CREATE TABLE IF NOT EXISTS anotacoes (
    id     bigserial PRIMARY KEY,
    dia    date NOT NULL,
    texto  text NOT NULL,
    criado timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS anotacoes_dia_idx ON anotacoes (dia);

  -- tentativas de login (o IP só é guardado como hash)
  CREATE TABLE IF NOT EXISTS tentativas_login (
    ip_hash text NOT NULL,
    ts      timestamptz NOT NULL DEFAULT now(),
    ok      boolean NOT NULL DEFAULT false
  );
  CREATE INDEX IF NOT EXISTS tentativas_idx ON tentativas_login (ip_hash, ts);
`;

export async function db(): Promise<Pool> {
  if (!pool) {
    const bruto = urlBanco();
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(bruto);
    const url = new URL(bruto);
    url.searchParams.delete('sslmode');
    pool = new Pool({
      connectionString: url.toString(),
      max: 3,
      connectionTimeoutMillis: 8000,
      ssl: local ? false : { rejectUnauthorized: true },
    });
    pool.on('error', (e) => console.error('[painel] conexão com o banco', e.message));
  }
  pronto ??= pool.query(TABELAS).catch((e) => {
    pronto = null;
    throw e;
  });
  await pronto;
  return pool;
}

// Eventos detalhados com mais de 13 meses são apagados. Os contatos ficam até alguém apagar no painel.
export async function limparAntigos(p: Pool) {
  await p.query(`DELETE FROM eventos WHERE ts < now() - interval '13 months'`);
  await p.query(`DELETE FROM tentativas_login WHERE ts < now() - interval '30 days'`);
}
