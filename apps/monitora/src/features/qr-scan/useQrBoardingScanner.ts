import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_ERROR_MESSAGES } from '@camino/contracts/http';
import { createProvisionalCameraScanner } from '../../lib/camera/camera-scanner';
import {
  createProvisionalQrScanValidator,
  type QrStudentCandidate,
} from './qr-scan-service';
import type { QrScannerVisualState } from './qr-scan-types';

export type UseQrBoardingScannerParams = {
  visible: boolean;
  stopId: string;
  initialOnBoardCount: number;
  capacity: number;
  candidates: QrStudentCandidate[];
  onBoardStudent: (studentId: string, stopId: string) => Promise<void>;
};

export type QrScannerFeedback = {
  title: string;
  message: string;
};

export type UseQrBoardingScannerResult = {
  visualState: QrScannerVisualState;
  onBoardCount: number;
  capacity: number;
  feedback: QrScannerFeedback;
  isFocusing: boolean;
  triggerFocusPulse: () => void;
};

const READY_FEEDBACK: QrScannerFeedback = {
  title: 'Listo para escanear',
  message: 'Apunta al código QR del carné del estudiante',
};

const RESULT_DISPLAY_MS = 2200;

/**
 * Orquesta los 4 estados dinámicos del escáner QR (`ready`, `success`, `error`,
 * `capacity_full`) sin botones estáticos, respetando RN-02 (sin override).
 */
export function useQrBoardingScanner({
  visible,
  stopId,
  initialOnBoardCount,
  capacity,
  candidates,
  onBoardStudent,
}: UseQrBoardingScannerParams): UseQrBoardingScannerResult {
  const [onBoardCount, setOnBoardCount] = useState(initialOnBoardCount);
  const [visualState, setVisualState] = useState<QrScannerVisualState>(() =>
    initialOnBoardCount >= capacity ? 'capacity_full' : 'ready',
  );
  const [feedback, setFeedback] = useState<QrScannerFeedback>(() =>
    initialOnBoardCount >= capacity
      ? {
          title: 'Capacidad completa',
          message: API_ERROR_MESSAGES.CAPACIDAD_AGOTADA,
        }
      : READY_FEEDBACK,
  );
  const [isFocusing, setIsFocusing] = useState(false);

  const onBoardRef = useRef(onBoardCount);
  onBoardRef.current = onBoardCount;

  const candidatesRef = useRef(candidates);
  candidatesRef.current = candidates;

  const onBoardStudentRef = useRef(onBoardStudent);
  onBoardStudentRef.current = onBoardStudent;

  // Sincroniza contador y estado inicial cada vez que se abre el escáner
  useEffect(() => {
    if (!visible) return;
    setOnBoardCount(initialOnBoardCount);
    onBoardRef.current = initialOnBoardCount;
    if (initialOnBoardCount >= capacity) {
      setVisualState('capacity_full');
      setFeedback({
        title: 'Capacidad completa',
        message: API_ERROR_MESSAGES.CAPACIDAD_AGOTADA,
      });
    } else {
      setVisualState('ready');
      setFeedback(READY_FEEDBACK);
    }
  }, [visible, initialOnBoardCount, capacity]);

  const validator = useMemo(
    () => createProvisionalQrScanValidator(() => candidatesRef.current),
    [visible],
  );

  // Secuencia dinámica provisional: aborda estudiante pendiente -> muestra error -> muestra capacidad agotada
  const provisionalSequence = useMemo(() => {
    const pendingStudent = candidates.find((c) => !c.alreadyBoarded);
    const seq: string[] = [];
    if (pendingStudent) {
      seq.push(`QR:STUDENT:${pendingStudent.id}`);
    }
    seq.push('QR:WRONG_ROUTE');
    seq.push('QR:CAPACITY_TEST');
    return seq;
  }, [visible]);

  useEffect(() => {
    if (!visible || initialOnBoardCount >= capacity) return;

    let cancelled = false;
    let resetTimer: ReturnType<typeof setTimeout> | undefined;

    const camera = createProvisionalCameraScanner({
      sequence: provisionalSequence,
      intervalMs: 3600,
    });

    const stopScanning = camera.startScanning((payload) => {
      if (cancelled) return;
      void (async () => {
        const result = await validator.validateScan(payload, {
          onBoardCount: onBoardRef.current,
          capacity,
          stopId,
        });
        if (cancelled) return;

        if (result.kind === 'capacity_full') {
          setOnBoardCount(capacity);
          onBoardRef.current = capacity;
          setVisualState('capacity_full');
          setFeedback({
            title: 'Capacidad completa',
            message: result.message,
          });
          stopScanning();
          return;
        }

        if (result.kind === 'success') {
          setOnBoardCount(result.nextOnBoardCount);
          onBoardRef.current = result.nextOnBoardCount;
          setVisualState('success');
          setFeedback({
            title: result.studentName,
            message: 'Abordaje registrado correctamente',
          });

          try {
            await onBoardStudentRef.current(result.studentId, stopId);
          } catch {
            // Si la transición ya fue aplicada, mantenemos el estado visual
          }

          if (cancelled) return;

          resetTimer = setTimeout(() => {
            if (cancelled) return;
            if (onBoardRef.current >= capacity) {
              setVisualState('capacity_full');
              setFeedback({
                title: 'Capacidad completa',
                message: API_ERROR_MESSAGES.CAPACIDAD_AGOTADA,
              });
              stopScanning();
            } else {
              setVisualState('ready');
              setFeedback(READY_FEEDBACK);
            }
          }, RESULT_DISPLAY_MS);
          return;
        }

        // Estado error
        setVisualState('error');
        setFeedback({
          title: result.title,
          message: result.message,
        });
        resetTimer = setTimeout(() => {
          if (cancelled) return;
          setVisualState('ready');
          setFeedback(READY_FEEDBACK);
        }, RESULT_DISPLAY_MS);
      })();
    });

    return () => {
      cancelled = true;
      stopScanning();
      if (resetTimer !== undefined) {
        clearTimeout(resetTimer);
      }
    };
  }, [
    visible,
    initialOnBoardCount,
    capacity,
    stopId,
    validator,
    provisionalSequence,
  ]);

  const triggerFocusPulse = useCallback(() => {
    if (visualState !== 'ready') return;
    setIsFocusing(true);
    setTimeout(() => {
      setIsFocusing(false);
    }, 450);
  }, [visualState]);

  return {
    visualState,
    onBoardCount,
    capacity,
    feedback,
    isFocusing,
    triggerFocusPulse,
  };
}
