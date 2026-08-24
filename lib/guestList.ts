import { normalizeCode, STATUS, type GuestRow } from '@/lib/guest';

/** Columns the spreadsheet must provide for the scanner to work. */
export const REQUIRED_COLUMNS = ['code', 'status'] as const;

/** Columns the app understands. Anything else in the sheet is carried through untouched. */
export const KNOWN_COLUMNS = ['id', 'code', 'status'] as const;

const DEFAULT_STATUS = STATUS.available;

export type ParseError = { title: string; detail: string };

export const isParseError = (value: GuestRow[] | ParseError): value is ParseError =>
  !Array.isArray(value);

/**
 * Turns the raw rows of a sheet into guest rows, or explains what is wrong with it.
 *
 * Kept free of file and workbook handling so the rules that decide whether a
 * spreadsheet is usable can be tested on plain objects.
 */
export function parseGuestRows(rows: Record<string, unknown>[]): GuestRow[] | ParseError {
  if (rows.length === 0) {
    return { title: 'No rows found', detail: 'The sheet has a header but no data rows.' };
  }

  const headers = Object.keys(rows[0]);

  // Spreadsheets are typed by hand, so `Code`, `CODE` and ` code ` all resolve to
  // the same column; the first header that matches a name wins.
  const columnOf = new Map<string, string>();
  for (const header of headers) {
    const canonical = header.trim().toLowerCase();
    if ((KNOWN_COLUMNS as readonly string[]).includes(canonical) && !columnOf.has(canonical)) {
      columnOf.set(canonical, header);
    }
  }

  const missing = REQUIRED_COLUMNS.filter((column) => !columnOf.has(column));
  if (missing.length > 0) {
    return {
      title: 'Missing columns',
      detail: `Add ${missing.join(' and ')} to your sheet. Found: ${headers.join(', ') || '(none)'}.`,
    };
  }

  const codeHeader = columnOf.get('code')!;
  const statusHeader = columnOf.get('status')!;
  const idHeader = columnOf.get('id');

  const usable = rows.filter((row) => normalizeCode(row[codeHeader]) !== '');
  if (usable.length === 0) {
    return { title: 'No codes', detail: 'Every row has an empty code cell.' };
  }

  return usable.map((row) => {
    const extras = { ...row };
    for (const header of columnOf.values()) delete extras[header];
    const id = idHeader === undefined ? '' : String(row[idHeader] ?? '').trim();

    return {
      ...extras,
      code: normalizeCode(row[codeHeader]),
      status: String(row[statusHeader] ?? '').trim() || DEFAULT_STATUS,
      ...(id ? { id } : {}),
    } as GuestRow;
  });
}
