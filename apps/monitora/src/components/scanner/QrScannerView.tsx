import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Icon, baseTokens } from '@camino/ui';
import type { QrScannerVisualState } from '../../features/qr-scan/qr-scan-types';
import type { QrScannerFeedback } from '../../features/qr-scan/useQrBoardingScanner';

export type QrScannerViewProps = {
  busCode: string;
  stopName: string;
  visualState: QrScannerVisualState;
  onBoardCount: number;
  capacity: number;
  feedback: QrScannerFeedback;
  isFocusing: boolean;
  onPressViewfinder: () => void;
  onClose: () => void;
};

const FRAME_SIZE = 232;
const LASER_TRAVEL = FRAME_SIZE - 44;

function QrFrameSvg({ strokeColor }: { strokeColor: string }) {
  return (
    <Svg
      height={FRAME_SIZE}
      style={styles.frameSvg}
      viewBox="0 0 232 232"
      width={FRAME_SIZE}
    >
      {/* Esquina superior izquierda */}
      <Path
        d="M 10 46 L 10 22 Q 10 10 22 10 L 46 10"
        fill="none"
        stroke={strokeColor}
        strokeLinecap="round"
        strokeWidth={4}
      />
      {/* Esquina superior derecha */}
      <Path
        d="M 186 10 L 210 10 Q 222 10 222 22 L 222 46"
        fill="none"
        stroke={strokeColor}
        strokeLinecap="round"
        strokeWidth={4}
      />
      {/* Esquina inferior izquierda */}
      <Path
        d="M 10 186 L 10 210 Q 10 222 22 222 L 46 222"
        fill="none"
        stroke={strokeColor}
        strokeLinecap="round"
        strokeWidth={4}
      />
      {/* Esquina inferior derecha */}
      <Path
        d="M 186 222 L 210 222 Q 222 222 222 210 L 222 186"
        fill="none"
        stroke={strokeColor}
        strokeLinecap="round"
        strokeWidth={4}
      />
    </Svg>
  );
}

/**
 * Componente puramente presentacional (SRP) del visor QR en sus 4 estados:
 * `ready`, `success`, `error` y `capacity_full`.
 *
 * Paleta blanca minimalista: check verde en éxito e ícono rojo en error/bloqueo,
 * sin textos ni bloques rojos y sin opción de override (RN-02).
 */
export function QrScannerView({
  busCode,
  stopName,
  visualState,
  onBoardCount,
  capacity,
  feedback,
  isFocusing,
  onPressViewfinder,
  onClose,
}: QrScannerViewProps) {
  const laserY = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(
    new Animated.Value(capacity > 0 ? Math.min(onBoardCount / capacity, 1) : 0),
  ).current;

  // Línea de escaneo animada solo en estado `ready`
  useEffect(() => {
    if (visualState !== 'ready') {
      laserY.setValue(0);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(laserY, {
          toValue: LASER_TRAVEL,
          duration: 1650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(laserY, {
          toValue: 0,
          duration: 1650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );

    animation.start();
    return () => animation.stop();
  }, [visualState, laserY]);

  // Transición suave de la barra de ocupación
  useEffect(() => {
    const ratio = capacity > 0 ? Math.min(onBoardCount / capacity, 1) : 0;
    Animated.timing(progressAnim, {
      toValue: ratio,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
      isInteraction: false,
    }).start();
  }, [onBoardCount, capacity, progressAnim]);

  const isReady = visualState === 'ready';
  const isSuccess = visualState === 'success';
  const isError = visualState === 'error';
  const isFull = visualState === 'capacity_full';

  const frameStrokeColor = isSuccess
    ? '#16a34a'
    : isReady
      ? PRIMARY
      : '#cbd5e1';

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <SafeAreaView style={styles.screen} testID="qr-scanner-view">
      {/* Cabecera */}
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Cerrar escáner QR"
          accessibilityRole="button"
          onPress={onClose}
          style={styles.closeButton}
          testID="qr-scanner-close"
        >
          <Icon color={NAVY} name="chevron-left" size={22} />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Escáner QR</Text>
          <Text numberOfLines={1} style={styles.headerSubtitle}>
            {busCode} · {stopName}
          </Text>
        </View>

        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.body}>
        {/* Tarjeta de contador de ocupación */}
        <View style={styles.occupancyCard} testID="qr-occupancy-card">
          <View style={styles.occupancyHeader}>
            <View style={styles.occupancyLabelRow}>
              <Icon color={NAVY} name="users" size={16} />
              <Text style={styles.occupancyLabel}>Ocupación del vehículo</Text>
            </View>
            <Text style={styles.occupancyCounter} testID="qr-occupancy-count">
              {onBoardCount}/{capacity}
            </Text>
          </View>

          <View style={styles.progressTrack}>
            <Animated.View
              style={[
                styles.progressFill,
                {
                  width: progressWidth,
                  backgroundColor: isFull ? NAVY : PRIMARY,
                },
              ]}
            />
          </View>

          <Text style={styles.occupancyHint}>
            {isFull
              ? 'Cupo máximo nominal alcanzado (RN-02).'
              : `${Math.max(capacity - onBoardCount, 0)} cupos disponibles`}
          </Text>
        </View>

        {/* Visor QR con marco SVG */}
        <Pressable
          accessibilityLabel={
            isFull
              ? 'Visor QR bloqueado por capacidad agotada'
              : 'Visor QR activo, toca para enfocar'
          }
          accessibilityRole="button"
          disabled={!isReady}
          onPress={onPressViewfinder}
          style={styles.viewfinderCard}
          testID={`qr-viewfinder-${visualState}`}
        >
          <View style={styles.frameContainer}>
            <QrFrameSvg strokeColor={frameStrokeColor} />

            {/* Línea láser animada en estado listo */}
            {isReady ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.scanLaser,
                  { transform: [{ translateY: laserY }] },
                ]}
              />
            ) : null}

            {/* Contenido central según estado */}
            <View style={styles.frameCenter}>
              {isReady ? (
                <>
                  <Icon
                    color={isFocusing ? PRIMARY : '#94a3b8'}
                    name="search"
                    size={36}
                  />
                  <Text style={styles.readyHint}>
                    {isFocusing ? 'Enfocando…' : 'Buscando código QR…'}
                  </Text>
                </>
              ) : null}

              {isSuccess ? (
                <View style={styles.statusIconCircleSuccess}>
                  <Icon color="#16a34a" name="circle-check" size={44} />
                </View>
              ) : null}

              {isError ? (
                <View style={styles.statusIconCircleNeutral}>
                  <Icon color="#dc2626" name="triangle-alert" size={42} />
                </View>
              ) : null}

              {isFull ? (
                <View style={styles.statusIconCircleNeutral}>
                  <Icon color="#dc2626" name="lock-keyhole" size={40} />
                </View>
              ) : null}
            </View>
          </View>
        </Pressable>

        {/* Tarjeta de retroalimentación (superficie blanca, textos neutros) */}
        <View style={styles.feedbackCard} testID="qr-feedback-card">
          <View style={styles.feedbackRow}>
            {isSuccess ? (
              <Icon color="#16a34a" name="circle-check" size={20} />
            ) : isError || isFull ? (
              <Icon color="#dc2626" name="triangle-alert" size={20} />
            ) : (
              <Icon color={PRIMARY} name="info" size={20} />
            )}
            <Text style={styles.feedbackTitle}>{feedback.title}</Text>
          </View>
          <Text style={styles.feedbackMessage}>{feedback.message}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const PRIMARY = baseTokens.colors.actionPrimary;
const NAVY = baseTokens.colors.navy900;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: baseTokens.spacing.md,
    height: 56,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  closeButton: {
    width: baseTokens.sizes.touchMin,
    height: baseTokens.sizes.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  headerText: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: baseTokens.typography.section.fontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: NAVY,
  },
  headerSubtitle: {
    fontFamily: baseTokens.typography.caption.fontFamily,
    fontSize: 12,
    color: baseTokens.colors.textMuted,
  },
  headerSpacer: {
    width: baseTokens.sizes.touchMin,
  },
  body: {
    flex: 1,
    paddingHorizontal: baseTokens.spacing.pageMargin,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 16,
  },
  occupancyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 14,
    gap: 8,
  },
  occupancyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  occupancyLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  occupancyLabel: {
    fontFamily: baseTokens.typography.bodySmall.fontFamily,
    fontSize: 13,
    fontWeight: '600',
    color: NAVY,
  },
  occupancyCounter: {
    fontFamily: baseTokens.typography.section.fontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: NAVY,
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  occupancyHint: {
    fontFamily: baseTokens.typography.caption.fontFamily,
    fontSize: 12,
    color: baseTokens.colors.textMuted,
  },
  viewfinderCard: {
    flex: 1,
    minHeight: 270,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  frameContainer: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  frameSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  scanLaser: {
    position: 'absolute',
    top: 22,
    left: 22,
    right: 22,
    height: 2,
    backgroundColor: PRIMARY,
    borderRadius: 2,
    opacity: 0.85,
  },
  frameCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  readyHint: {
    fontFamily: baseTokens.typography.caption.fontFamily,
    fontSize: 13,
    color: baseTokens.colors.textMuted,
    textAlign: 'center',
  },
  statusIconCircleSuccess: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIconCircleNeutral: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 16,
    gap: 6,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  feedbackTitle: {
    fontFamily: baseTokens.typography.section.fontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: NAVY,
    flex: 1,
  },
  feedbackMessage: {
    fontFamily: baseTokens.typography.caption.fontFamily,
    fontSize: 13,
    lineHeight: 19,
    color: baseTokens.colors.textBody,
  },
});
