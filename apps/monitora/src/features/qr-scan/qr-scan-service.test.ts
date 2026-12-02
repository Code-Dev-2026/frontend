import { describe, expect, it } from 'vitest';
import { API_ERROR_MESSAGES } from '@camino/contracts/http';
import { createProvisionalQrScanValidator } from './qr-scan-service';

describe('ProvisionalQrScanValidator (FE-10)', () => {
  const candidates = [
    { id: 'std-103', fullName: 'Lucía Ramírez', alreadyBoarded: true },
    { id: 'std-104', fullName: 'Mateo Torres', alreadyBoarded: false },
  ];

  it('registra abordaje exitoso y suma 1 a la ocupación cuando hay cupo', async () => {
    const validator = createProvisionalQrScanValidator(() => candidates);

    const result = await validator.validateScan('QR:STUDENT:std-104', {
      onBoardCount: 14,
      capacity: 20,
      stopId: 'stop-2',
    });

    expect(result).toEqual({
      kind: 'success',
      studentId: 'std-104',
      studentName: 'Mateo Torres',
      nextOnBoardCount: 15,
    });
  });

  it('retorna error si el estudiante ya fue escaneado o ya está a bordo', async () => {
    const validator = createProvisionalQrScanValidator(() => candidates);

    const result = await validator.validateScan('QR:STUDENT:std-103', {
      onBoardCount: 14,
      capacity: 20,
      stopId: 'stop-2',
    });

    expect(result.kind).toBe('error');
    if (result.kind === 'error') {
      expect(result.reason).toBe('duplicate_scan');
    }
  });

  it('retorna error si el QR corresponde a otra ruta o formato inválido', async () => {
    const validator = createProvisionalQrScanValidator(() => candidates);

    const wrongRoute = await validator.validateScan('QR:WRONG_ROUTE', {
      onBoardCount: 14,
      capacity: 20,
      stopId: 'stop-2',
    });
    expect(wrongRoute.kind).toBe('error');

    const invalid = await validator.validateScan('INVALID_PAYLOAD', {
      onBoardCount: 14,
      capacity: 20,
      stopId: 'stop-2',
    });
    expect(invalid.kind).toBe('error');
  });

  it('bloquea el abordaje con CAPACIDAD_AGOTADA al alcanzar el tope (RN-02)', async () => {
    const validator = createProvisionalQrScanValidator(() => candidates);

    const result = await validator.validateScan('QR:STUDENT:std-104', {
      onBoardCount: 20,
      capacity: 20,
      stopId: 'stop-2',
    });

    expect(result).toEqual({
      kind: 'capacity_full',
      code: 'CAPACIDAD_AGOTADA',
      message: API_ERROR_MESSAGES.CAPACIDAD_AGOTADA,
    });
  });
});
