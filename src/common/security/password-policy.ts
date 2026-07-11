import { BadRequestException } from '@nestjs/common';

export const PASSWORD_MIN_LENGTH = 8;

export function assertStrongPassword(password: string) {
  const normalized = password ?? '';

  if (normalized.length < PASSWORD_MIN_LENGTH) {
    throw new BadRequestException(
      `Şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalıdır.`,
    );
  }

  if (!/[A-Z]/.test(normalized)) {
    throw new BadRequestException('Şifre en az 1 büyük harf içermelidir.');
  }

  if (!/[a-z]/.test(normalized)) {
    throw new BadRequestException('Şifre en az 1 küçük harf içermelidir.');
  }

  if (!/[0-9]/.test(normalized)) {
    throw new BadRequestException('Şifre en az 1 rakam içermelidir.');
  }
}

export function buildFullName(firstName: string, lastName?: string | null) {
  return [firstName?.trim(), lastName?.trim()]
    .filter((value) => Boolean(value))
    .join(' ')
    .trim();
}
