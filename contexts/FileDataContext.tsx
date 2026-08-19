import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/** A row of the guest list as loaded from the spreadsheet. */
export type GuestRow = {
  QRCode: string;
  Status: string;
  'QR ID'?: string | number;
  scannedAt?: string;
  [column: string]: unknown;
};

/** A scan of a code that had already been used. */
export type DuplicateScan = {
  duplicateQRID: string;
  qrCode: string;
  scannedAt: string;
};

export type ScanResult = 'APPROVED' | 'DENIED' | 'DUPLICATE';

export type ScanOutcome = {
  result: ScanResult;
  /** Human-facing id from the `QR ID` column, when the code is known. */
  qrId: string | null;
  /** The raw payload that was scanned. */
  qrCode: string;
  /** For duplicates: when the code was accepted the first time. */
  previouslyScannedAt: string | null;
};

export type Stats = {
  total: number;
  scanned: number;
  pending: number;
  duplicates: number;
  /** 0..1 */
  progress: number;
};

const STORAGE_KEYS = {
  rows: 'fileData',
  duplicates: 'statedup',
} as const;

const SCANNED = 'scanned';
const PERSIST_DEBOUNCE_MS = 400;

/** Excel cells arrive as numbers, dates or padded strings; compare them consistently. */
export const normalizeCode = (value: unknown): string => String(value ?? '').trim();

const isScanned = (row: GuestRow): boolean =>
  String(row.Status ?? '').trim().toLowerCase() === SCANNED;

const buildIndex = (rows: GuestRow[]): Map<string, number> => {
  const index = new Map<string, number>();
  rows.forEach((row, position) => {
    const code = normalizeCode(row.QRCode);
    // First occurrence wins so a duplicated spreadsheet row cannot shadow the original.
    if (code && !index.has(code)) index.set(code, position);
  });
  return index;
};

type FileDataContextValue = {
  fileData: GuestRow[];
  duplicates: DuplicateScan[];
  stats: Stats;
  /** `false` until the persisted state has been read back from storage. */
  isHydrated: boolean;
  /** Replaces the guest list, e.g. after loading a new spreadsheet. */
  setFileData: (rows: GuestRow[]) => void;
  /** Validates a scanned payload and records the result. */
  registerScan: (code: string) => ScanOutcome;
  clearFileData: () => Promise<void>;
};

const FileDataContext = createContext<FileDataContextValue | null>(null);

export const FileDataProvider = ({ children }: { children: React.ReactNode }) => {
  const [fileData, setRows] = useState<GuestRow[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateScan[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  // Mirrors of the state so `registerScan` can decide synchronously without
  // depending on a render having flushed first.
  const rowsRef = useRef<GuestRow[]>([]);
  const indexRef = useRef<Map<string, number>>(new Map());

  const commitRows = useCallback((rows: GuestRow[]) => {
    rowsRef.current = rows;
    indexRef.current = buildIndex(rows);
    setRows(rows);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      try {
        const [[, storedRows], [, storedDuplicates]] = await AsyncStorage.multiGet([
          STORAGE_KEYS.rows,
          STORAGE_KEYS.duplicates,
        ]);
        if (cancelled) return;
        if (storedRows) commitRows(JSON.parse(storedRows) as GuestRow[]);
        if (storedDuplicates) setDuplicates(JSON.parse(storedDuplicates) as DuplicateScan[]);
      } catch (error) {
        console.warn('QRPass: could not restore saved data', error);
      } finally {
        if (!cancelled) setIsHydrated(true);
      }
    };

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [commitRows]);

  // Persist after hydration only — writing before the read completes would
  // overwrite the saved guest list with the initial empty array. Debounced so a
  // burst of scans does not re-serialize a large list on every tap.
  useEffect(() => {
    if (!isHydrated) return;
    const timer = setTimeout(() => {
      AsyncStorage.multiSet([
        [STORAGE_KEYS.rows, JSON.stringify(fileData)],
        [STORAGE_KEYS.duplicates, JSON.stringify(duplicates)],
      ]).catch((error) => console.warn('QRPass: could not save data', error));
    }, PERSIST_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [fileData, duplicates, isHydrated]);

  const setFileData = useCallback(
    (rows: GuestRow[]) => {
      commitRows(rows);
      setDuplicates([]);
    },
    [commitRows],
  );

  const registerScan = useCallback(
    (rawCode: string): ScanOutcome => {
      const qrCode = normalizeCode(rawCode);
      const position = indexRef.current.get(qrCode);

      if (position === undefined) {
        return { result: 'DENIED', qrId: null, qrCode, previouslyScannedAt: null };
      }

      const row = rowsRef.current[position];
      const qrId = row['QR ID'] === undefined ? null : String(row['QR ID']);
      const scannedAt = new Date().toISOString();

      if (isScanned(row)) {
        const previouslyScannedAt = typeof row.scannedAt === 'string' ? row.scannedAt : null;
        setDuplicates((previous) => [
          ...previous,
          { duplicateQRID: qrId ?? qrCode, qrCode, scannedAt },
        ]);
        return { result: 'DUPLICATE', qrId, qrCode, previouslyScannedAt };
      }

      const next = [...rowsRef.current];
      next[position] = { ...row, Status: SCANNED, scannedAt };
      commitRows(next);

      return { result: 'APPROVED', qrId, qrCode, previouslyScannedAt: null };
    },
    [commitRows],
  );

  const clearFileData = useCallback(async () => {
    commitRows([]);
    setDuplicates([]);
    try {
      await AsyncStorage.multiRemove([STORAGE_KEYS.rows, STORAGE_KEYS.duplicates]);
    } catch (error) {
      console.warn('QRPass: could not clear saved data', error);
    }
  }, [commitRows]);

  const stats = useMemo<Stats>(() => {
    const total = fileData.length;
    const scanned = fileData.reduce((count, row) => count + (isScanned(row) ? 1 : 0), 0);
    return {
      total,
      scanned,
      pending: total - scanned,
      duplicates: duplicates.length,
      progress: total > 0 ? scanned / total : 0,
    };
  }, [fileData, duplicates]);

  const value = useMemo<FileDataContextValue>(
    () => ({
      fileData,
      duplicates,
      stats,
      isHydrated,
      setFileData,
      registerScan,
      clearFileData,
    }),
    [fileData, duplicates, stats, isHydrated, setFileData, registerScan, clearFileData],
  );

  return <FileDataContext.Provider value={value}>{children}</FileDataContext.Provider>;
};

export const useFileData = (): FileDataContextValue => {
  const context = useContext(FileDataContext);
  if (!context) {
    throw new Error('useFileData must be used inside a <FileDataProvider>');
  }
  return context;
};
