export type StudioDeepLinkTarget =
  | { kind: 'verify_email'; token: string }
  | { kind: 'reset_password'; token: string }
  | { kind: 'google_oauth'; code: string }
  | { kind: 'edit_order'; orderId: string }
  | { kind: 'booking'; bookingId: string };

/**
 * Parses incoming Universal Links (https://icxora.com/...) and custom scheme links
 * (icxstudios://...) dispatched by ICX Studios emails, OAuth callbacks, and Paystack redirects:
 * - https://icxora.com/auth/verify-email?token=<token>
 * - https://icxora.com/account/security?verify=<token>
 * - https://icxora.com/auth/reset-password?token=<token>
 * - https://icxora.com/auth/google-callback?code=<code>
 * - https://icxora.com/editing/<orderId>
 * - https://icxora.com/bookings/<bookingId>
 */
export function parseStudioDeepLink(rawUrl: string | null | undefined): StudioDeepLinkTarget | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  try {
    const normalized = rawUrl.startsWith('icxstudios://')
      ? rawUrl.replace(/^icxstudios:\/\//, 'https://icxora.com/')
      : rawUrl;
    const parsed = new URL(normalized);
    const pathname = parsed.pathname.replace(/\/+$/, '');

    const verifyToken =
      parsed.searchParams.get('verify') ||
      (pathname.includes('/verify-email') ? parsed.searchParams.get('token') : null);
    if (verifyToken && verifyToken.trim().length > 0) {
      return { kind: 'verify_email', token: verifyToken.trim() };
    }

    const googleCode =
      pathname.includes('/auth/google-callback') ? parsed.searchParams.get('code') : null;
    if (googleCode && googleCode.trim().length > 0) {
      return { kind: 'google_oauth', code: googleCode.trim() };
    }

    const resetToken = parsed.searchParams.get('token');
    if (
      resetToken &&
      resetToken.trim().length > 0 &&
      (pathname.includes('/auth/reset-password') || pathname.includes('/reset-password'))
    ) {
      return { kind: 'reset_password', token: resetToken.trim() };
    }

    const editingMatch = pathname.match(/\/editing\/([0-9a-fA-F-]{8,})/);
    if (editingMatch?.[1]) {
      return { kind: 'edit_order', orderId: editingMatch[1] };
    }

    const bookingMatch = pathname.match(/\/bookings\/([0-9a-fA-F-]{8,})/);
    if (bookingMatch?.[1]) {
      return { kind: 'booking', bookingId: bookingMatch[1] };
    }

    return null;
  } catch {
    return null;
  }
}
