import { useIsFocused } from '@react-navigation/native';
import { useAudioPlayer } from 'expo-audio';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Overlay from '@/components/Overlay';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Colors, FontSizes, Fonts, Radius, ResultColors, Spacing } from '@/constants/Theme';
import { useFileData } from '@/contexts/FileDataContext';
import type { ScanOutcome } from '@/lib/guest';

/** How long a result stays on screen before the scanner re-arms itself. */
const RESULT_DURATION_MS = 2200;

const COPY: Record<ScanOutcome['result'], { title: string; icon: IconSymbolName }> = {
  APPROVED: { title: 'APPROVED', icon: 'checkmark.circle.fill' },
  DENIED: { title: 'DENIED', icon: 'xmark.circle.fill' },
  DUPLICATE: { title: 'ALREADY USED', icon: 'exclamationmark.triangle.fill' },
};

const relativeTime = (iso: string): string => {
  const elapsed = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(elapsed) || elapsed < 0) return 'earlier';

  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return `${Math.floor(elapsed / 1000)} sec ago`;
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.floor(hours / 24)} d ago`;
};

export default function ScanScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { stats } = useFileData();
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return <View style={styles.screen} />;
  }

  if (!permission.granted) {
    return (
      <Centered
        title="Camera access needed"
        body={
          permission.canAskAgain
            ? 'QRPass needs the camera to read the passes. Nothing is uploaded anywhere.'
            : 'Camera access was denied. Enable it for QRPass in the system settings to scan.'
        }
        action={
          permission.canAskAgain
            ? { label: 'Allow camera', icon: 'camera.fill', onPress: requestPermission }
            : undefined
        }
      />
    );
  }

  if (stats.total === 0) {
    return (
      <Centered
        title="No guest list loaded"
        body="Load an Excel or CSV file first; the scanner needs it to validate each pass."
        action={{
          label: 'Go to Load',
          icon: 'tray.and.arrow.down.fill',
          onPress: () => router.push('/'),
        }}
      />
    );
  }

  // Mounting the scanner only while the tab is focused releases the camera when
  // the user navigates away, and resets the torch and any pending result for
  // free on the way back — no blur effect needed to undo state by hand.
  return isFocused ? <Scanner /> : <View style={styles.screen} />;
}

function Scanner() {
  const insets = useSafeAreaInsets();
  const { stats, registerScan } = useFileData();

  const [torchOn, setTorchOn] = useState(false);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);

  const player = useAudioPlayer(require('@/assets/sounds/scan-sound.mp3'));

  // Blocks the burst of callbacks the camera fires while a code stays in frame.
  const isLocked = useRef(false);
  const releaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (releaseTimer.current) {
      clearTimeout(releaseTimer.current);
      releaseTimer.current = null;
    }
    setOutcome(null);
    isLocked.current = false;
  }, []);

  // Re-arm after returning from the background: a lock taken right before the
  // app was suspended would otherwise leave the scanner permanently frozen.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') dismiss();
    });
    return () => subscription.remove();
  }, [dismiss]);

  useEffect(
    () => () => {
      if (releaseTimer.current) clearTimeout(releaseTimer.current);
    },
    [],
  );

  const handleBarcodeScanned = useCallback(
    ({ data }: { data: string }) => {
      if (!data || isLocked.current) return;
      isLocked.current = true;

      const result = registerScan(data);
      setOutcome(result);

      // The clip always runs to the end, so rewind before replaying it.
      void player.seekTo(0);
      player.play();

      const feedback =
        result.result === 'APPROVED'
          ? Haptics.NotificationFeedbackType.Success
          : result.result === 'DUPLICATE'
            ? Haptics.NotificationFeedbackType.Warning
            : Haptics.NotificationFeedbackType.Error;
      Haptics.notificationAsync(feedback).catch(() => {});

      if (releaseTimer.current) clearTimeout(releaseTimer.current);
      releaseTimer.current = setTimeout(dismiss, RESULT_DURATION_MS);
    },
    [registerScan, player, dismiss],
  );

  return (
    <View style={styles.screen}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torchOn}
        // Without this the camera also decodes EAN, PDF417 and friends, so
        // unrelated printing on the pass could trigger a scan.
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={outcome ? undefined : handleBarcodeScanned}
      />

      <Overlay />

      <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
        <View style={styles.counter}>
          <Text style={styles.counterValue}>
            {stats.scanned}
            <Text style={styles.counterTotal}>/{stats.total}</Text>
          </Text>
          <Text style={styles.counterLabel}>checked in</Text>
        </View>

        <Pressable
          onPress={() => setTorchOn((on) => !on)}
          style={({ pressed }) => [
            styles.torch,
            torchOn && styles.torchOn,
            pressed && styles.pressed,
          ]}
          accessibilityRole="switch"
          accessibilityLabel="Flashlight"
          accessibilityState={{ checked: torchOn }}
        >
          <IconSymbol
            name={torchOn ? 'bolt.fill' : 'bolt.slash.fill'}
            size={24}
            color={torchOn ? Colors.textInverse : Colors.text}
          />
        </Pressable>
      </View>

      {outcome ? (
        <ResultSheet outcome={outcome} onDismiss={dismiss} bottomInset={insets.bottom} />
      ) : (
        <Text style={[styles.hint, { bottom: insets.bottom + Spacing.xxl }]}>
          Point the camera at the QR code on the pass
        </Text>
      )}
    </View>
  );
}

function ResultSheet({
  outcome,
  onDismiss,
  bottomInset,
}: {
  outcome: ScanOutcome;
  onDismiss: () => void;
  bottomInset: number;
}) {
  const { title, icon } = COPY[outcome.result];
  const tint = ResultColors[outcome.result];

  return (
    <Pressable
      style={styles.resultBackdrop}
      onPress={onDismiss}
      accessibilityLabel={`${title}. Tap to continue scanning.`}
      accessibilityLiveRegion="assertive"
    >
      <View style={[styles.resultCard, { borderColor: tint, marginBottom: bottomInset + Spacing.xl }]}>
        <View style={[styles.resultBadge, { backgroundColor: tint }]}>
          <IconSymbol name={icon} size={34} color={Colors.textInverse} />
        </View>

        <Text style={[styles.resultTitle, { color: tint }]}>{title}</Text>

        {outcome.id && <Text style={styles.resultId}>ID {outcome.id}</Text>}

        <Text style={styles.resultCode} numberOfLines={2} ellipsizeMode="middle">
          {outcome.code}
        </Text>

        {outcome.result === 'DUPLICATE' && outcome.previouslyScannedAt && (
          <Text style={styles.resultMeta}>
            First scanned {relativeTime(outcome.previouslyScannedAt)}
          </Text>
        )}

        <PrimaryButton label="Continue" onPress={onDismiss} style={styles.resultButton} />
      </View>
    </Pressable>
  );
}

function Centered({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { label: string; icon: IconSymbolName; onPress: () => void };
}) {
  return (
    <View style={[styles.screen, styles.centered]}>
      <Text style={styles.centeredTitle}>{title}</Text>
      <Text style={styles.centeredBody}>{body}</Text>
      {action && (
        <PrimaryButton
          label={action.label}
          icon={action.icon}
          onPress={action.onPress}
          style={styles.centeredAction}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  centeredTitle: {
    fontFamily: Fonts.display,
    fontSize: FontSizes.title,
    color: Colors.text,
    textAlign: 'center',
  },
  centeredBody: {
    fontSize: FontSizes.body,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
  },
  centeredAction: { alignSelf: 'stretch', marginTop: Spacing.sm },

  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  counter: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  counterValue: { fontFamily: Fonts.display, fontSize: FontSizes.title, color: Colors.brand },
  counterTotal: { color: Colors.textMuted, fontSize: FontSizes.body },
  counterLabel: { fontSize: FontSizes.caption, color: Colors.textMuted },

  torch: {
    width: 52,
    height: 52,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchOn: { backgroundColor: Colors.brand, borderColor: Colors.brand },
  pressed: { opacity: 0.7 },

  hint: {
    position: 'absolute',
    alignSelf: 'center',
    color: Colors.text,
    fontSize: FontSizes.body,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },

  resultBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.lg,
  },
  resultCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 2,
    padding: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  resultBadge: {
    width: 64,
    height: 64,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultTitle: { fontFamily: Fonts.display, fontSize: FontSizes.display, letterSpacing: 1 },
  resultId: { fontFamily: Fonts.display, fontSize: FontSizes.subtitle, color: Colors.text },
  resultCode: { fontSize: FontSizes.caption, color: Colors.textMuted, textAlign: 'center' },
  resultMeta: { fontSize: FontSizes.body, color: Colors.text },
  resultButton: { alignSelf: 'stretch', marginTop: Spacing.sm },
});
