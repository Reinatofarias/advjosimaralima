import { COOKIE, json } from '@/lib/painel/sessao';

export async function POST() {
  const r = json({ ok: true });
  r.cookies.set(COOKIE, '', { path: '/', httpOnly: true, secure: true, sameSite: 'strict', maxAge: 0 });
  return r;
}
