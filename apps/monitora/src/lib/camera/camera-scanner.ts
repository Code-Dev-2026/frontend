// PROVISIONAL: Interfaz DIP para escaneo de cámara QR.
// En fase de integración real se reemplazará por expo-camera + expo-haptics.

export type CameraPermissionStatus = 'granted' | 'denied' | 'undetermined';

export interface CameraScannerGateway {
  requestPermission(): Promise<CameraPermissionStatus>;
  startScanning(onDetect: (payload: string) => void): () => void;
}

export type ProvisionalCameraOptions = {
  /** Secuencia de payloads QR simulados automáticamente en modo visor activo. */
  sequence: string[];
  /** Intervalo base en milisegundos entre lecturas automáticas. */
  intervalMs?: number;
};

/**
 * Simulador dinámico de cámara QR para fase UI sin cámara nativa.
 * Emite lecturas automáticas de forma periódica mientras el escáner está activo,
 * evitando botones estáticos de simulación en la interfaz.
 */
export function createProvisionalCameraScanner(
  options: ProvisionalCameraOptions,
): CameraScannerGateway {
  const { sequence, intervalMs = 2400 } = options;

  return {
    async requestPermission(): Promise<CameraPermissionStatus> {
      return 'granted';
    },

    startScanning(onDetect: (payload: string) => void): () => void {
      if (sequence.length === 0) {
        return () => {};
      }

      let index = 0;
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      function scheduleNext() {
        if (stopped || index >= sequence.length) return;
        timer = setTimeout(() => {
          if (stopped) return;
          const payload = sequence[index];
          index += 1;
          if (payload !== undefined) {
            onDetect(payload);
          }
          scheduleNext();
        }, intervalMs);
      }

      scheduleNext();

      return () => {
        stopped = true;
        if (timer !== undefined) {
          clearTimeout(timer);
        }
      };
    },
  };
}
