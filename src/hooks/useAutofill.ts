import { useCallback, useState } from 'react';
import { sendRuntimeMessage } from '../services';
import type {
  ActiveInsertResult,
  AutofillExecutionResult,
  AutofillFillItem,
  PageScanResult,
} from '../types';

export function useAutofill() {
  const [scanning, setScanning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [insertingId, setInsertingId] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<PageScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLatestScan = useCallback(async () => {
    const res = await sendRuntimeMessage<PageScanResult | null>({ type: 'GET_LATEST_SCAN' });
    if (res.ok && res.data) {
      setScanResult(res.data);
    }
  }, []);

  const scanActiveTab = useCallback(async (openOverlay = false): Promise<PageScanResult | null> => {
    setScanning(true);
    setError(null);
    try {
      const res = await sendRuntimeMessage<PageScanResult>({
        type: 'SCAN_ACTIVE_TAB',
        openOverlay,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Unable to scan active tab.');
        return null;
      }
      setScanResult(res.data);
      if (res.data.permissionError) {
        setError(res.data.permissionError);
      }
      return res.data;
    } finally {
      setScanning(false);
    }
  }, []);

  const insertIntoActiveField = useCallback(
    async (
      fieldId: string,
      value: string,
      isSensitive: boolean,
      confirmSensitive: boolean,
      itemKind: 'field' | 'snippet' = 'field',
    ): Promise<{ ok: true; data: ActiveInsertResult } | { ok: false; error: string }> => {
      setInsertingId(fieldId);
      setError(null);
      try {
        const res = await sendRuntimeMessage<ActiveInsertResult>({
          type: 'INSERT_VALUE_INTO_ACTIVE_TAB',
          fieldId,
          itemKind,
          value,
          isSensitive,
          confirmSensitive,
        });
        if (!res.ok || !res.data) {
          const errMsg = res.error ?? 'Unable to insert into active page field.';
          setError(errMsg);
          return { ok: false, error: errMsg };
        }
        return { ok: true, data: res.data };
      } finally {
        setInsertingId(null);
      }
    },
    [],
  );

  const applyAutofill = useCallback(
    async (
      tabId: number,
      items: AutofillFillItem[],
      confirmSensitive: boolean,
    ): Promise<AutofillExecutionResult | null> => {
      setApplying(true);
      setError(null);
      try {
        const res = await sendRuntimeMessage<AutofillExecutionResult>({
          type: 'APPLY_AUTOFILL',
          tabId,
          items,
          confirmSensitive,
        });
        if (!res.ok || !res.data) {
          setError(res.error ?? 'Autofill failed.');
          return null;
        }
        return res.data;
      } finally {
        setApplying(false);
      }
    },
    [],
  );

  return {
    scanning,
    applying,
    insertingId,
    scanResult,
    setScanResult,
    error,
    setError,
    loadLatestScan,
    scanActiveTab,
    insertIntoActiveField,
    applyAutofill,
  };
}
