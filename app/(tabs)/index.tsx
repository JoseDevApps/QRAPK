import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as XLSX from 'xlsx';

import { IconSymbol } from '@/components/ui/IconSymbol';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Colors, FontSizes, Fonts, Radius, Spacing } from '@/constants/Theme';
import { normalizeCode, useFileData, type GuestRow } from '@/contexts/FileDataContext';

/** Columns the spreadsheet must provide for the scanner to work. */
const REQUIRED_COLUMNS = ['QRCode', 'Status'] as const;

const ACCEPTED_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.ms-excel', // .xls
  'text/csv',
  'text/comma-separated-values',
];

type ParseError = { title: string; detail: string };

/** Reads the picked file and returns its rows, or an explanation of what is wrong. */
async function readGuestList(uri: string): Promise<GuestRow[] | ParseError> {
  // `bytes()` hands us the raw file, so no base64 round-trip through `atob` is
  // needed and large lists no longer triple their memory footprint while loading.
  const bytes = await new File(uri).bytes();
  const workbook = XLSX.read(bytes, { type: 'array' });

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { title: 'Empty file', detail: 'The file does not contain any sheet.' };
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], {
    defval: '',
  });

  if (rows.length === 0) {
    return {
      title: 'No rows found',
      detail: `Sheet "${sheetName}" has a header but no data rows.`,
    };
  }

  const headers = Object.keys(rows[0]);
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length > 0) {
    return {
      title: 'Missing columns',
      detail: `Add ${missing.join(' and ')} to your sheet. Found: ${headers.join(', ') || '(none)'}.`,
    };
  }

  const usable = rows.filter((row) => normalizeCode(row.QRCode) !== '');
  if (usable.length === 0) {
    return { title: 'No QR codes', detail: 'Every row has an empty QRCode cell.' };
  }

  return usable.map((row) => ({
    ...row,
    QRCode: normalizeCode(row.QRCode),
    Status: String(row.Status ?? '').trim() || 'available',
  })) as GuestRow[];
}

export default function LoadScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { stats, isHydrated, setFileData, clearFileData } = useFileData();

  const [isLoading, setIsLoading] = useState(false);
  const [helpVisible, setHelpVisible] = useState(false);
  const [error, setError] = useState<ParseError | null>(null);

  const pickGuestList = useCallback(async () => {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ACCEPTED_TYPES,
        copyToCacheDirectory: true,
      });

      // SDK 49 renamed this field; the old `result.type === 'cancel'` check
      // silently fell through and crashed on `result.assets[0]`.
      if (result.canceled) return;

      const asset = result.assets[0];
      if (!asset) return;

      setIsLoading(true);
      const parsed = await readGuestList(asset.uri);

      if (!Array.isArray(parsed)) {
        setError(parsed);
        return;
      }

      setFileData(parsed);
      router.push('/scan');
    } catch (cause) {
      console.warn('QRPass: could not read the guest list', cause);
      setError({
        title: 'Could not read the file',
        detail: 'Make sure it is a valid .xlsx, .xls or .csv file and try again.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [router, setFileData]);

  const confirmClear = useCallback(() => {
    Alert.alert(
      'Clear loaded data?',
      `This deletes the guest list (${stats.total} rows) and the scan history from this device.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => void clearFileData() },
      ],
    );
  }, [clearFileData, stats.total]);

  const hasData = stats.total > 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxl }]}
      >
        <View style={styles.header}>
          <Image
            source={require('@/assets/images/qr-logo.jpeg')}
            style={styles.logo}
            accessibilityIgnoresInvertColors
          />
          <Text style={styles.wordmark}>
            QR<Text style={styles.wordmarkAccent}> Pass</Text>
          </Text>
        </View>

        <View
          style={styles.statusCard}
          accessibilityRole="summary"
          accessibilityLabel={
            hasData
              ? `${stats.total} guests loaded, ${stats.scanned} already scanned`
              : 'No guest list loaded'
          }
        >
          {!isHydrated ? (
            <Text style={styles.statusHint}>Restoring your last session…</Text>
          ) : hasData ? (
            <>
              <Text style={styles.statusTitle}>Guest list ready</Text>
              <View style={styles.statusRow}>
                <Stat label="Guests" value={stats.total} />
                <Stat label="Scanned" value={stats.scanned} tint={Colors.approved} />
                <Stat label="Pending" value={stats.pending} tint={Colors.brand} />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.statusTitle}>No guest list yet</Text>
              <Text style={styles.statusHint}>
                Load a spreadsheet with a QRCode and a Status column to start scanning.
              </Text>
            </>
          )}
        </View>

        <View style={styles.actions}>
          <PrimaryButton
            label={hasData ? 'Load another file' : 'Load guest list'}
            icon="doc.badge.plus"
            onPress={pickGuestList}
            loading={isLoading}
            accessibilityHint="Opens the file picker to choose an Excel or CSV file"
          />
          {hasData && (
            <PrimaryButton
              label="Go to scanner"
              icon="qrcode.viewfinder"
              variant="secondary"
              onPress={() => router.push('/scan')}
            />
          )}
          <PrimaryButton
            label="Need help?"
            icon="questionmark.circle"
            variant="secondary"
            onPress={() => setHelpVisible(true)}
          />
          <PrimaryButton
            label="Clear data"
            icon="trash"
            variant="danger"
            disabled={!hasData}
            onPress={confirmClear}
          />
        </View>

        {error && (
          <View style={styles.errorCard} accessibilityRole="alert">
            <IconSymbol name="exclamationmark.triangle.fill" size={20} color={Colors.denied} />
            <View style={styles.errorBody}>
              <Text style={styles.errorTitle}>{error.title}</Text>
              <Text style={styles.errorDetail}>{error.detail}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      <HelpModal visible={helpVisible} onClose={() => setHelpVisible(false)} />
    </View>
  );
}

function Stat({ label, value, tint = Colors.text }: { label: string; value: number; tint?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: tint }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function HelpModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalOverlay} onPress={onClose} accessibilityLabel="Close help">
        <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
          <Text style={styles.modalTitle}>How it works</Text>
          <Text style={styles.modalBody}>
            1. Prepare an .xlsx, .xls or .csv file with one row per guest.{'\n\n'}
            2. It must contain a <Text style={styles.code}>QRCode</Text> column with the code
            printed on each pass, and a <Text style={styles.code}>Status</Text> column set to
            <Text style={styles.code}> available</Text>.{'\n\n'}
            3. An optional <Text style={styles.code}>QR ID</Text> column is shown on screen when a
            pass is scanned, so staff can recognise the guest.{'\n\n'}
            4. Scans are saved on the device as you go, so you can close the app and continue later.
            Export the result from the Report tab.
          </Text>
          <PrimaryButton label="Got it" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xl, gap: Spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm },
  logo: { width: 40, height: 40, resizeMode: 'contain' },
  wordmark: {
    fontFamily: Fonts.display,
    fontSize: FontSizes.hero,
    color: Colors.text,
  },
  wordmarkAccent: { color: Colors.brand },

  statusCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  statusTitle: {
    fontFamily: Fonts.display,
    fontSize: FontSizes.title,
    color: Colors.text,
  },
  statusHint: { fontSize: FontSizes.body, color: Colors.textMuted, lineHeight: 22 },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { alignItems: 'center', flex: 1 },
  statValue: { fontFamily: Fonts.display, fontSize: FontSizes.display },
  statLabel: { fontSize: FontSizes.caption, color: Colors.textMuted, marginTop: Spacing.xs },

  actions: { gap: Spacing.md },

  errorCard: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceAlt,
    borderColor: Colors.denied,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  errorBody: { flex: 1, gap: Spacing.xs },
  errorTitle: { fontFamily: Fonts.display, fontSize: FontSizes.subtitle, color: Colors.denied },
  errorDetail: { fontSize: FontSizes.body, color: Colors.textMuted, lineHeight: 20 },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  modalTitle: { fontFamily: Fonts.display, fontSize: FontSizes.title, color: Colors.brand },
  modalBody: { fontSize: FontSizes.body, color: Colors.text, lineHeight: 22 },
  code: { color: Colors.brand, fontFamily: Fonts.display },
});
