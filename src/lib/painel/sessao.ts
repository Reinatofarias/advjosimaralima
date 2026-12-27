import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { temBanco, urlBanco } from './db';

export const COOKIE = 'jl_painel';
const DIAS = 30;

export const painelConfigurado = () => Boolean(process.env.PAINEL_SENHA) && temBanco();

// A chave da assinatura sai da senha e do endereço do banco: trocar a senha derruba todos os acessos abertos.
const chave = () => crypto.createHash('sha256').update(`painel|${process.env.PAINEL_SENHA}|${urlBanco()}`).digest();
const assinar = (v: string) => crypto.createHmac('sha256', chave()).update(v).digest('base64url');
const igual = (a: string, b: string) =>
  crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());

export function criarSessao() {
  const exp = String(Date.now() + DIAS * 864e5);
  return { valor: `${exp}.${assinar(exp)}`, maxAge: DIAS * 86400 };
}

export function logado(req: NextRequest) {
  if (!painelConfigurado()) return false;
  const [exp, sig] = (req.cookies.get(COOKIE)?.value ?? '').split('.');
  return Boolean(exp && sig) && Number(exp) > Date.now() && igual(sig, assinar(exp));
}

export const senhaConfere = (tentativa: unknown) =>
  typeof tentativa === 'string' && Boolean(process.env.PAINEL_SENHA) && igual(tentativa, process.env.PAINEL_SENHA!);

export function hashIp(req: NextRequest) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  return crypto.createHmac('sha256', chave()).update(ip).digest('hex').slice(0, 32);
}

export const json = (corpo: unknown, status = 200) =>
  NextResponse.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });

// Toda rota do painel passa por aqui: exige login e devolve um erro legível se o banco falhar.
export function protegida(fn: (req: NextRequest) => Promise<NextResponse>) {
  return async (req: NextRequest) => {
    if (!logado(req)) return json({ erro: 'Entre de novo para continuar.' }, 401);
    try {
      return await fn(req);
    } catch (e) {
      console.error('[painel]', req.nextUrl.pathname, (e as Error).message);
      return json({ erro: 'Não foi possível acessar os dados agora.' }, 500);
    }
  };
}
