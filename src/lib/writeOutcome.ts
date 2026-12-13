export const SALES_QUERY_LIMIT = 1500;
export const OUTFLOWS_QUERY_LIMIT = 1500;
export const AUDIT_QUERY_LIMIT = 500;

/** True when a result set hit its query limit and may be incomplete. */
export function isPossiblyTruncated(count: number, limitValue: number): boolean {
  return count >= limitValue;
}

export interface WriteOutcome {
  id: string;
  /** True when the write is queued locally and not yet server-confirmed. */
  queued: boolean;
}

/**
 * Firestore write promises only resolve on server acknowledgement, so
 * awaiting one while offline leaves counter forms stuck in Saving. This
 * helper resolves as queued when the browser is offline or the write does
 * not settle quickly, letting staff keep entering sales. The write itself
 * continues in the background through the persistent local cache and syncs
 * when connectivity returns. A fast server rejection (for example a rules
 * denial while online) still surfaces as an error.
 */
export async function settleWrite(
  write: Promise<unknown>,
  options: { online?: boolean; timeoutMs?: number } = {}
): Promise<boolean> {
  const online =
    options.online ??
    (typeof navigator === 'undefined' ? true : navigator.onLine);
  if (!online) {
    void write.catch(() => {});
    return true;
  }
  const timeoutMs = options.timeoutMs ?? 3000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });
  try {
    const result = await Promise.race([
      write.then(() => 'done' as const),
      timeout,
    ]);
    if (result === 'timeout') {
      void write.catch(() => {});
      return true;
    }
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Deterministic audit log IDs. Firestore rules require the audit record
 * for a sale edit to live at {saleId}__v{newVersion} and for a delete at
 * {saleId}__delete, in the same atomic batch as the sale mutation.
 */
export function editAuditLogId(saleId: string, version: number): string {
  return `${saleId}__v${version}`;
}

export function deleteAuditLogId(saleId: string): string {
  return `${saleId}__delete`;
}
