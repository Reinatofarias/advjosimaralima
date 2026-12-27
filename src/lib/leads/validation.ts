import { SERVICE_OPTIONS } from '@/config/services';

/**
 * Remove tags HTML e espaços excedentes
 */
export function sanitizeString(input: string): string {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/[<>'"&]/g, '')
    .trim();
}

/**
 * Aplica máscara de telefone brasileiro: (00) 00000-0000 ou (00) 0000-0000
 */
export function maskPhoneBR(value: string): string {
  let digits = value.replace(/\D/g, '');
  // Quem digita ou preenche com +55 passa de 11 dígitos: tira o 55 em vez de cortar o final do número
  if (digits.length > 11 && digits.startsWith('55')) digits = digits.slice(2);
  digits = digits.slice(0, 11);

  if (digits.length <= 2) {
    return digits.length > 0 ? `(${digits}` : '';
  }
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Normaliza número para envio ao WhatsApp e webhook: 55 + DDD + dígitos
 */
export function normalizePhone(value: string): string {
  let digits = value.replace(/\D/g, '');

  // Se o usuário digitou com 55 no início (12 ou 13 dígitos)
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }

  // Se tem 10 ou 11 dígitos, adiciona DDI 55
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  return digits;
}

// DDDs que existem no Brasil
const DDDS = new Set(
  '11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' ')
);

/**
 * Diz o que está errado no telefone, ou null se estiver correto.
 * Aceita celular (DDD + 9 + 8 dígitos) e fixo (DDD + 8 dígitos começando de 2 a 5, usado no WhatsApp Business).
 */
export function phoneErrorBR(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  const clean = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;

  if (!clean) return 'Informe um número de WhatsApp válido com DDD.';
  if (clean.length >= 2 && !DDDS.has(clean.slice(0, 2))) return 'Este DDD não existe. Confira o número.';
  if (clean.length < 10) return 'O número está incompleto. Informe o DDD e todos os dígitos.';
  if (clean.length > 11) return 'O número tem dígitos a mais. Confira, por favor.';

  const number = clean.slice(2);
  if (clean.length === 10 && !/^[2-5]/.test(number)) return 'Falta um dígito. O celular tem 9 números depois do DDD.';
  if (clean.length === 11 && !number.startsWith('9')) return 'Confira o número. O celular começa com 9 depois do DDD.';

  // Números inventados: 99999-9999, 91234-5678
  if (/(\d)\1{7}$/.test(number) || number.endsWith('12345678')) return 'Confira o número. Precisamos dele para falar com você.';

  return null;
}

export interface FormValidationResult {
  isValid: boolean;
  errors: {
    nome?: string;
    telefone?: string;
    servico?: string;
  };
}

export function validateLeadForm(data: {
  nome: string;
  telefone: string;
  servico: string;
}): FormValidationResult {
  const errors: FormValidationResult['errors'] = {};

  const cleanName = sanitizeString(data.nome);
  if (!cleanName || cleanName.length < 2) {
    errors.nome = 'Por favor, informe seu nome.';
  } else if (cleanName.length > 100) {
    errors.nome = 'O nome não deve ultrapassar 100 caracteres.';
  }

  const phoneError = phoneErrorBR(data.telefone || '');
  if (phoneError) {
    errors.telefone = phoneError;
  }

  const validServiceValues = SERVICE_OPTIONS.map((opt) => opt.value as string);
  if (!data.servico || !validServiceValues.includes(data.servico)) {
    errors.servico = 'Por favor, selecione qual assunto deseja tratar.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
