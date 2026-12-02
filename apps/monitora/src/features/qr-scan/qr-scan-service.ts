import { API_ERROR_MESSAGES } from '@camino/contracts/http';
import type {
  QrScanContext,
  QrScanResult,
  QrScanValidator,
} from './qr-scan-types';

export type QrStudentCandidate = {
  id: string;
  fullName: string;
  alreadyBoarded: boolean;
};

/**
 * PROVISIONAL: Validador local de códigos QR para la fase UI (FE-10).
 * En fase de integración real conectará directamente con `@camino/contracts/attendance`.
 *
 * Regla RN-02: nunca permite exceder `context.capacity` ni ofrece override.
 */
export function createProvisionalQrScanValidator(
  getCandidates: () => QrStudentCandidate[],
): QrScanValidator {
  const scannedIds = new Set<string>();

  return {
    async validateScan(
      payload: string,
      context: QrScanContext,
    ): Promise<QrScanResult> {
      // RN-02: bloqueo estricto al alcanzar capacidad nominal
      if (context.onBoardCount >= context.capacity) {
        return {
          kind: 'capacity_full',
          code: 'CAPACIDAD_AGOTADA',
          message: API_ERROR_MESSAGES.CAPACIDAD_AGOTADA,
        };
      }

      const trimmed = payload.trim();

      if (trimmed === 'QR:WRONG_ROUTE') {
        return {
          kind: 'error',
          reason: 'wrong_route',
          title: 'Estudiante de otra ruta',
          message:
            'El carné escaneado no corresponde a esta ruta ni a la parada actual.',
        };
      }

      if (trimmed === 'QR:DUPLICATE') {
        return {
          kind: 'error',
          reason: 'duplicate_scan',
          title: 'Abordaje ya registrado',
          message:
            'Este estudiante ya fue registrado a bordo en el recorrido actual.',
        };
      }

      if (trimmed === 'QR:CAPACITY_TEST') {
        return {
          kind: 'capacity_full',
          code: 'CAPACIDAD_AGOTADA',
          message: API_ERROR_MESSAGES.CAPACIDAD_AGOTADA,
        };
      }

      if (!trimmed.startsWith('QR:STUDENT:')) {
        return {
          kind: 'error',
          reason: 'invalid_qr',
          title: 'Código QR no reconocido',
          message:
            'Asegúrate de enfocar el código oficial del carné estudiantil.',
        };
      }

      const studentId = trimmed.replace('QR:STUDENT:', '');
      const candidates = getCandidates();
      const student = candidates.find((c) => c.id === studentId);

      if (!student) {
        return {
          kind: 'error',
          reason: 'wrong_route',
          title: 'Estudiante no asignado',
          message: 'El carné escaneado no pertenece a la lista de esta parada.',
        };
      }

      if (student.alreadyBoarded || scannedIds.has(student.id)) {
        return {
          kind: 'error',
          reason: 'duplicate_scan',
          title: 'Abordaje ya registrado',
          message: `${student.fullName} ya se encuentra registrado a bordo.`,
        };
      }

      scannedIds.add(student.id);

      return {
        kind: 'success',
        studentId: student.id,
        studentName: student.fullName,
        nextOnBoardCount: context.onBoardCount + 1,
      };
    },
  };
}
