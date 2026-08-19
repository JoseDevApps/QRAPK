import { File, Paths } from 'expo-file-system';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as XLSX from 'xlsx';

import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Colors, FontSizes, Fonts, Radius, Spacing } from '@/constants/Theme';
import { useFileData, type DuplicateScan } from '@/contexts/FileDataContext';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** `2026-08-19_14-05` — safe on every filesystem and sorts chronologically. */
const fileStamp = (): string =>
  new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');

const formatTimestamp = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? 'Unknown'
    : date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

export default function ReportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { fileData, duplicates, stats, isHydrated } = useFileData();
  const [isExporting, setIsExporting] = useState(false);

  // Newest first: during an event the most recent conflict is the one staff need.
  const recentDuplicates = useMemo(
    () => [...duplicates].sort((a, b) => b.scannedAt.localeCompare(a.scannedAt)),
    [duplicates],
  );

  const exportToExcel = useCallback(async () => {
    setIsExporting(true);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Sharing unavailable', 'This device cannot share files from QRPass.');
        return;
      }

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(fileData), 'Guest list');
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet(
          recentDuplicates.length > 0
            ? recentDuplicates
            : // json_to_sheet on an empty array produces a sheet with no header row.
              [{ duplicateQRID: '', qrCode: '', scannedAt: '' }],
        ),
        'Duplicates',
      );
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet([
          { Metric: 'Guests', Value: stats.total },
          { Metric: 'Checked in', Value: stats.scanned },
          { Metric: 'Pending', Value: stats.pending },
          { Metric: 'Duplicate scans', Value: stats.duplicates },
          { Metric: 'Exported at', Value: new Date().toISOString() },
        ]),
        'Summary',
      );

      const base64 = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });
      const file = new File(Paths.cache, `qrpass_report_${fileStamp()}.xlsx`);
      file.create({ overwrite: true });
      file.write(base64, { encoding: 'base64' });

      await Sharing.shareAsync(file.uri, {
        mimeType: XLSX_MIME,
        dialogTitle: 'Export QR report',
        UTI: 'com.microsoft.excel.xlsx',
      });
    } catch (error) {
      console.warn('QRPass: export failed', error);
      Alert.alert('Export failed', 'The report could not be created. Please try again.');
    } finally {
      setIsExporting(false);
    }
  }, [fileData, recentDuplicates, stats]);

  if (isHydrated && stats.total === 0) {
    return (
      <View style={[styles.screen, styles.centered, { paddingTop: insets.top }]}>
        <Text style={styles.emptyTitle}>Nothing to report yet</Text>
        <Text style={styles.emptyBody}>
          Load a guest list and scan a few passes; the summary will appear here.
        </Text>
        <PrimaryButton
          label="Go to Load"
          icon="tray.and.arrow.down.fill"
          onPress={() => router.push('/')}
          style={styles.emptyAction}
        />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <FlatList
        data={recentDuplicates}
        keyExtractor={(item, index) => `${item.duplicateQRID}-${item.scannedAt}-${index}`}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + Spacing.xxl },
        ]}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.pageTitle}>Report</Text>

            <View style={styles.card}>
              <View style={styles.progressHeader}>
                <Text style={styles.cardTitle}>Check-in progress</Text>
                <Text style={styles.percentage}>{Math.round(stats.progress * 100)}%</Text>
              </View>
              <ProgressBar value={stats.progress} label="Check-in progress" />
              <Text style={styles.progressCaption}>
                {stats.scanned} of {stats.total} guests checked in
              </Text>
            </View>

            <View style={styles.metrics}>
              <Metric label="Checked in" value={stats.scanned} tint={Colors.approved} />
              <Metric label="Pending" value={stats.pending} tint={Colors.brand} />
              <Metric label="Duplicates" value={stats.duplicates} tint={Colors.duplicate} />
            </View>

            <PrimaryButton
              label="Export to Excel"
              icon="square.and.arrow.up"
              onPress={exportToExcel}
              loading={isExporting}
              accessibilityHint="Creates a spreadsheet with the guest list, duplicates and a summary"
            />

            <Text style={styles.sectionTitle}>
              Duplicate scans{stats.duplicates > 0 ? ` (${stats.duplicates})` : ''}
            </Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.emptyList}>
            No duplicate scans. Every pass has been used at most once.
          </Text>
        }
        renderItem={({ item }) => <DuplicateRow item={item} />}
      />
    </View>
  );
}

function Metric({ label, value, tint }: { label: string; value: number; tint: string }) {
  return (
    <View style={styles.metric} accessibilityRole="text" accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.metricValue, { color: tint }]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function DuplicateRow({ item }: { item: DuplicateScan }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>ID {item.duplicateQRID || 'Unknown'}</Text>
        <Text style={styles.rowCode} numberOfLines={1} ellipsizeMode="middle">
          {item.qrCode}
        </Text>
      </View>
      <Text style={styles.rowTime}>{formatTimestamp(item.scannedAt)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  centered: { justifyContent: 'center', alignItems: 'center', padding: Spacing.xl, gap: Spacing.md },
  emptyTitle: { fontFamily: Fonts.display, fontSize: FontSizes.title, color: Colors.text },
  emptyBody: {
    fontSize: FontSizes.body,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
  },
  emptyAction: { alignSelf: 'stretch', marginTop: Spacing.sm },

  list: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg },
  header: { gap: Spacing.md, marginBottom: Spacing.sm },
  pageTitle: {
    fontFamily: Fonts.display,
    fontSize: FontSizes.hero,
    color: Colors.text,
    textAlign: 'center',
  },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  cardTitle: { fontFamily: Fonts.display, fontSize: FontSizes.subtitle, color: Colors.text },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  percentage: { fontFamily: Fonts.display, fontSize: FontSizes.title, color: Colors.brand },
  progressCaption: { fontSize: FontSizes.caption, color: Colors.textMuted },

  metrics: { flexDirection: 'row', gap: Spacing.sm },
  metric: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  metricValue: { fontFamily: Fonts.display, fontSize: FontSizes.display },
  metricLabel: { fontSize: FontSizes.caption, color: Colors.textMuted, marginTop: Spacing.xs },

  sectionTitle: {
    fontFamily: Fonts.display,
    fontSize: FontSizes.subtitle,
    color: Colors.text,
    marginTop: Spacing.sm,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.duplicate,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  rowMain: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: Fonts.display, fontSize: FontSizes.body, color: Colors.text },
  rowCode: { fontSize: FontSizes.caption, color: Colors.textMuted },
  rowTime: { fontSize: FontSizes.caption, color: Colors.textMuted, textAlign: 'right' },

  emptyList: {
    fontSize: FontSizes.body,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingVertical: Spacing.lg,
  },
});
