import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { FileDataProvider, useFileData, type GuestRow } from '@/contexts/FileDataContext';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories are hoisted above imports.
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const guests: GuestRow[] = [
  { QRCode: 'AAA-111', Status: 'available', 'QR ID': 'G-01' },
  { QRCode: 'BBB-222', Status: 'available', 'QR ID': 'G-02' },
];

const wrapper = ({ children }: { children: ReactNode }) => (
  <FileDataProvider>{children}</FileDataProvider>
);

const renderStore = async () => {
  const view = await renderHook(() => useFileData(), { wrapper });
  await waitFor(() => expect(view.result.current.isHydrated).toBe(true));
  await act(() => view.result.current.setFileData(guests));
  return view;
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('registerScan', () => {
  it('approves a code that is on the list and marks it scanned', async () => {
    const { result } = await renderStore();

    let outcome!: ReturnType<typeof result.current.registerScan>;
    await act(() => {
      outcome = result.current.registerScan('AAA-111');
    });

    expect(outcome.result).toBe('APPROVED');
    expect(outcome.qrId).toBe('G-01');
    expect(result.current.stats.scanned).toBe(1);
    expect(result.current.stats.pending).toBe(1);
  });

  it('denies a code that is not on the list', async () => {
    const { result } = await renderStore();

    let outcome!: ReturnType<typeof result.current.registerScan>;
    await act(() => {
      outcome = result.current.registerScan('ZZZ-999');
    });

    expect(outcome.result).toBe('DENIED');
    expect(outcome.qrId).toBeNull();
    expect(result.current.stats.scanned).toBe(0);
  });

  // The previous implementation read `currentTime` out of scope on this path and
  // passed an updater function to a setter that only accepted an array.
  it('flags the second scan of the same code as a duplicate', async () => {
    const { result } = await renderStore();

    await act(() => {
      result.current.registerScan('AAA-111');
    });

    let outcome!: ReturnType<typeof result.current.registerScan>;
    await act(() => {
      outcome = result.current.registerScan('AAA-111');
    });

    expect(outcome.result).toBe('DUPLICATE');
    expect(outcome.previouslyScannedAt).toEqual(expect.any(String));
    expect(result.current.stats.duplicates).toBe(1);
    // A duplicate must not inflate the check-in count.
    expect(result.current.stats.scanned).toBe(1);
  });

  it('ignores surrounding whitespace in the scanned payload', async () => {
    const { result } = await renderStore();

    let outcome!: ReturnType<typeof result.current.registerScan>;
    await act(() => {
      outcome = result.current.registerScan('  BBB-222 \n');
    });

    expect(outcome.result).toBe('APPROVED');
  });
});

describe('persistence', () => {
  it('does not overwrite stored data before hydration finishes', async () => {
    await AsyncStorage.setItem('fileData', JSON.stringify(guests));

    const { result } = await renderHook(() => useFileData(), { wrapper });
    await waitFor(() => expect(result.current.isHydrated).toBe(true));

    expect(result.current.fileData).toHaveLength(2);
    await waitFor(async () =>
      expect(JSON.parse((await AsyncStorage.getItem('fileData')) ?? '[]')).toHaveLength(2),
    );
  });

  it('clears both the guest list and the scan history', async () => {
    const { result } = await renderStore();
    await act(() => {
      result.current.registerScan('AAA-111');
    });

    await act(async () => {
      await result.current.clearFileData();
    });

    expect(result.current.fileData).toHaveLength(0);
    expect(result.current.duplicates).toHaveLength(0);
    expect(await AsyncStorage.getItem('fileData')).toBeNull();
  });
});
