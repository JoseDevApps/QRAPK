import { isParseError, parseGuestRows } from '@/lib/guestList';

describe('parseGuestRows', () => {
  it('accepts a sheet with code and status', () => {
    const result = parseGuestRows([
      { id: 'G-01', code: 'AAA-111', status: 'available' },
      { id: 'G-02', code: 'BBB-222', status: 'available' },
    ]);

    expect(isParseError(result)).toBe(false);
    expect(result).toEqual([
      { id: 'G-01', code: 'AAA-111', status: 'available' },
      { id: 'G-02', code: 'BBB-222', status: 'available' },
    ]);
  });

  // Sheets are typed by hand, so the header casing cannot be trusted.
  it('matches headers regardless of case and padding', () => {
    const result = parseGuestRows([{ ID: 'G-01', ' Code ': 'AAA-111', STATUS: 'available' }]);

    expect(result).toEqual([{ id: 'G-01', code: 'AAA-111', status: 'available' }]);
  });

  it('reports which required columns are missing', () => {
    const result = parseGuestRows([{ id: 'G-01', code: 'AAA-111' }]);

    expect(isParseError(result)).toBe(true);
    expect(result).toMatchObject({ title: 'Missing columns' });
    if (isParseError(result)) {
      expect(result.detail).toContain('status');
      // The message lists what the sheet does have, so the fix is obvious.
      expect(result.detail).toContain('code');
    }
  });

  it('defaults an empty status to available', () => {
    const result = parseGuestRows([{ code: 'AAA-111', status: '' }]);

    expect(result).toEqual([{ code: 'AAA-111', status: 'available' }]);
  });

  it('trims the code and drops rows without one', () => {
    const result = parseGuestRows([
      { code: '  AAA-111 ', status: 'available' },
      { code: '', status: 'available' },
    ]);

    expect(result).toEqual([{ code: 'AAA-111', status: 'available' }]);
  });

  it('carries unknown columns through untouched', () => {
    const result = parseGuestRows([
      { code: 'AAA-111', status: 'available', Table: 4, 'Guest name': 'Ana' },
    ]);

    expect(result).toEqual([
      { code: 'AAA-111', status: 'available', Table: 4, 'Guest name': 'Ana' },
    ]);
  });

  it('omits id when the column is absent or blank', () => {
    const withoutColumn = parseGuestRows([{ code: 'AAA-111', status: 'available' }]);
    const withBlank = parseGuestRows([{ id: '  ', code: 'AAA-111', status: 'available' }]);

    expect(isParseError(withoutColumn)).toBe(false);
    expect(isParseError(withBlank)).toBe(false);
    if (isParseError(withoutColumn) || isParseError(withBlank)) return;

    expect(withoutColumn[0]).not.toHaveProperty('id');
    expect(withBlank[0]).not.toHaveProperty('id');
  });

  it('rejects a sheet whose code column is entirely empty', () => {
    const result = parseGuestRows([{ code: '', status: 'available' }]);

    expect(result).toMatchObject({ title: 'No codes' });
  });

  it('rejects a sheet with no data rows', () => {
    expect(parseGuestRows([])).toMatchObject({ title: 'No rows found' });
  });
});
