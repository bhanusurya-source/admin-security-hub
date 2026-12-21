export const PASS_QR_PREFIX = 'COMMUNIDY-PASS:';

// Returns the 6-digit code from a scanned QR, or null if it isn't a CommunIDy pass.
export function codeFromQr(data: string): string | null {
  const match = data.trim().match(/^COMMUNIDY-PASS:(\d{6})$/);
  return match ? match[1] : null;
}
