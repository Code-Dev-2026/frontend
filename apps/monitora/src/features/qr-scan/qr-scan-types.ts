import type { ApiErrorCode } from '@camino/contracts/http';

export type QrScannerVisualState =
  'ready' | 'success' | 'error' | 'capacity_full';

export type QrScanErrorReason = 'wrong_route' | 'duplicate_scan' | 'invalid_qr';

export type QrScanContext = {
  onBoardCount: number;
  capacity: number;
  stopId: string;
};

export type QrScanResult =
  | {
      kind: 'success';
      studentId: string;
      studentName: string;
      nextOnBoardCount: number;
    }
  | {
      kind: 'error';
      reason: QrScanErrorReason;
      title: string;
      message: string;
    }
  | {
      kind: 'capacity_full';
      code: Extract<ApiErrorCode, 'CAPACIDAD_AGOTADA'>;
      message: string;
    };

export interface QrScanValidator {
  validateScan(payload: string, context: QrScanContext): Promise<QrScanResult>;
}
