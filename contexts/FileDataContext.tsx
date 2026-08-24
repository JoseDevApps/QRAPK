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

import {
  buildIndex,
  computeStats,
  isScanned,
  migrateDuplicate,
  migrateRow,
  normalizeCode,
  STATUS,
  type DuplicateScan,
  type GuestRow,
  type ScanOutcome,
  type Stats,
} from '@/lib/guest';

const STORAGE_KEYS = {
  rows: 'fileData',
  duplicates: 'statedup',
} as const;

const PERSIST_DEBOUNCE_MS = 400;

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
        if (storedRows) {
          commitRows((JSON.parse(storedRows) as Record<string, unknown>[]).map(migrateRow));
        }
        if (storedDuplicates) {
          setDuplicates(
            (JSON.parse(storedDuplicates) as Record<string, unknown>[]).map(migrateDuplicate),
          );
        }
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
      const code = normalizeCode(rawCode);
      const position = indexRef.current.get(code);

      if (position === undefined) {
        return { result: 'DENIED', id: null, code, previouslyScannedAt: null };
      }

      const row = rowsRef.current[position];
      const id = row.id === undefined ? null : String(row.id);
      const scannedAt = new Date().toISOString();

      if (isScanned(row)) {
        const previouslyScannedAt = typeof row.scannedAt === 'string' ? row.scannedAt : null;
        setDuplicates((previous) => [...previous, { id: id ?? code, code, scannedAt }]);
        return { result: 'DUPLICATE', id, code, previouslyScannedAt };
      }

      const next = [...rowsRef.current];
      next[position] = { ...row, status: STATUS.scanned, scannedAt };
      commitRows(next);

      return { result: 'APPROVED', id, code, previouslyScannedAt: null };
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

  const stats = useMemo(() => computeStats(fileData, duplicates), [fileData, duplicates]);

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
