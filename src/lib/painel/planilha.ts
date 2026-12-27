// Lê os contatos copiados da planilha do Google (Ctrl+C) ou de um CSV exportado dela.
import { createHash } from 'crypto';

export interface ContatoPlanilha { id: string; ts: Date; nome: string; telefone: string; servico: string; status: string; nota: string }

const limpo = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Separa linhas e colunas respeitando aspas (uma célula pode ter quebra de linha).
function celulas(texto: string): string[][] {
  const sep = texto.includes('\t') ? '\t' : ',';
  const linhas: string[][] = [];
  let linha: string[] = [], cel = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c !== '"') cel += c;
      else if (texto[i + 1] === '"') { cel += '"'; i++; }
      else aspas = false;
    } else if (c === '"' && !cel) aspas = true;
    else if (c === sep) { linha.push(cel); cel = ''; }
    else if (c === '\n') { linhas.push([...linha, cel]); linha = []; cel = ''; }
    else if (c !== '\r') cel += c;
  }
  if (cel || linha.length) linhas.push([...linha, cel]);
  return linhas;
}

// Formulários antigos do site usavam outros nomes para os mesmos assuntos.
function servicoDe(v: string) {
  const s = limpo(v);
  if (/maternidade/.test(s)) return 'salario_maternidade';
  if (/negado|negou/.test(s)) return 'beneficio_negado';
  if (/gravidez/.test(s)) return 'gravidez_risco';
  if (/bpc|loas/.test(s)) return 'bpc_loas';
  if (/pensao/.test(s)) return 'pensao_morte';
  if (/rural/.test(s)) return 'aposentadoria_rural';
  if (!s || /^outro/.test(s)) return 'outro';
  return v.trim().slice(0, 80);
}

// [situação no painel, se o texto da planilha precisa ir para a observação]
function statusDe(v: string): [string, boolean] {
  const s = limpo(v);
  if (!s || s === 'selecionar') return ['novo', false];
  if (/^fechado/.test(s)) return ['cliente', false];
  if (/^perdido/.test(s)) return ['perdido', false];
  if (/^nao (resp|rep|deu retorno)/.test(s)) return ['sem_resposta', false];
  return ['atendimento', true];
}

function dataDe(v: string, anterior: Date | null): Date | null {
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) { const d = new Date(s); return isNaN(+d) ? null : d; }
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?:\s+(\d{1,2}):(\d{2}))?/.exec(s);
  if (!m) return null;
  const p = (n: string) => n.padStart(2, '0');
  const ano = m[3] ?? String((anterior ?? new Date()).getUTCFullYear()); // data digitada sem ano: usa o da linha de cima
  const d = new Date(`${ano}-${p(m[2])}-${p(m[1])}T${p(m[4] ?? '12')}:${m[5] ?? '00'}:00-03:00`);
  return isNaN(+d) ? null : d;
}

export function lerPlanilha(texto: string): { contatos: ContatoPlanilha[]; ignoradas: number } | null {
  const linhas = celulas(texto);
  const topo = linhas.findIndex((l) => { const c = l.map(limpo); return c.includes('data') && c.includes('nome') && c.includes('numero'); });
  if (topo < 0) return null;
  const cab = linhas[topo].map(limpo);
  const tentativas = cab.flatMap((c, i) => (/^tentativa/.test(c) ? [i] : []));
  const contatos = new Map<string, ContatoPlanilha>();
  let ignoradas = 0, anterior: Date | null = null;
  for (const l of linhas.slice(topo + 1)) {
    const v = (coluna: string) => (l[cab.indexOf(coluna)] ?? '').trim();
    if (!l.some((c) => c.trim()) || limpo(v('nome')) === 'nao apagar') continue;
    const ts = dataDe(v('data'), anterior), telefone = v('numero').replace(/\D/g, ''), nome = v('nome').slice(0, 120);
    if (!ts || !telefone || !nome) { ignoradas++; continue; }
    anterior = ts;
    const [status, anotar] = statusDe(v('status'));
    const datas = tentativas.map((i) => (l[i] ?? '').trim()).filter((t) => /\d/.test(t));
    const breakup = v('breakup');
    const nota = [
      anotar && v('status'), datas.length && `Tentativas: ${datas.join(', ')}`,
      breakup.length > 1 && breakup, v('observacoes'),
    ].filter(Boolean).join(' · ').replace(/\s+/g, ' ').slice(0, 500);
    // Mesmo contato, mesmo id: importar de novo não duplica.
    const h = createHash('sha256').update(`planilha|${ts.toISOString()}|${telefone}`).digest('hex');
    const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
    contatos.set(id, { id, ts, nome, telefone: telefone.slice(0, 20), servico: servicoDe(v('servico')), status, nota });
  }
  return { contatos: Array.from(contatos.values()), ignoradas };
}
