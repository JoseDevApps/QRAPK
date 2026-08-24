/**
 * The guest-list domain: the shape of the data and the pure rules over it.
 *
 * Deliberately free of React and of any native module, so the parsing and
 * scanning rules can be tested as plain functions.
 */

/** A row of the guest list as loaded from the spreadsheet. */
export type GuestRow = {
  /** The code printed on the pass. */
  code: string;
  /** `available` for an unused pass; the app writes `scanned`. */
  status: string;
  /** Optional human-facing identifier shown to the door staff. */
  id?: string;
  /** ISO timestamp written when the pass is accepted. */
  scannedAt?: string;
  [column: string]: unknown;
};

/** A scan of a code that had already been used. */
export type DuplicateScan = {
  id: string;
  code: string;
  scannedAt: string;
};

export type ScanResult = 'APPROVED' | 'DENIED' | 'DUPLICATE';

export type ScanOutcome = {
  result: ScanResult;
  /** Value of the `id` column, when the code is known. */
  id: string | null;
  /** The raw payload that was scanned. */
  code: string;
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

export const STATUS = {
  available: 'available',
  scanned: 'scanned',
} as const;

/** Excel cells arrive as numbers, dates or padded strings; compare them consistently. */
export const normalizeCode = (value: unknown): string => String(value ?? '').trim();

export const isScanned = (row: GuestRow): boolean =>
  String(row.status ?? '').trim().toLowerCase() === STATUS.scanned;

/** Maps each code to its row position, so a scan is a lookup and not a scan of the list. */
export const buildIndex = (rows: GuestRow[]): Map<string, number> => {
  const index = new Map<string, number>();
  rows.forEach((row, position) => {
    const code = normalizeCode(row.code);
    // First occurrence wins so a duplicated spreadsheet row cannot shadow the original.
    if (code && !index.has(code)) index.set(code, position);
  });
  return index;
};

export const computeStats = (rows: GuestRow[], duplicates: DuplicateScan[]): Stats => {
  const total = rows.length;
  const scanned = rows.reduce((count, row) => count + (isScanned(row) ? 1 : 0), 0);
  return {
    total,
    scanned,
    pending: total - scanned,
    duplicates: duplicates.length,
    progress: total > 0 ? scanned / total : 0,
  };
};

// --- Migration from the pre-3.0 column names -------------------------------
// Releases before 3.0 stored rows keyed `QRCode` / `Status` / `QR ID`. Reading
// those as-is would leave every code unindexed, so an upgrade mid-event would
// silently deny every guest. Rewrite them on the way out of storage instead.

const LEGACY = { code: 'QRCode', status: 'Status', id: 'QR ID' } as const;

export const migrateRow = (row: Record<string, unknown>): GuestRow => {
  if ('code' in row) return row as GuestRow;

  const { [LEGACY.code]: code, [LEGACY.status]: status, [LEGACY.id]: id, ...rest } = row;
  return {
    ...rest,
    code: normalizeCode(code),
    status: String(status ?? '').trim() || STATUS.available,
    ...(id === undefined || id === '' ? {} : { id: String(id) }),
  };
};

export const migrateDuplicate = (entry: Record<string, unknown>): DuplicateScan => ({
  id: String(entry.id ?? entry.duplicateQRID ?? ''),
  code: String(entry.code ?? entry.qrCode ?? ''),
  scannedAt: String(entry.scannedAt ?? ''),
});
