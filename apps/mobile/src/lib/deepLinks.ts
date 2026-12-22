export type StudioDeepLinkTarget =
  | { kind: 'verify_email'; token: string }
  | { kind: 'reset_password'; token: string }
  | { kind: 'google_oauth'; code: string }
  | { kind: 'edit_order'; orderId: string }
  | { kind: 'booking'; bookingId: string };

/**
 * Normalizes Universal Links (https://icxora.com/...), standalone custom scheme
 * links (icxstudios://...), and Expo Go dev links (exp://host:port/--/...)
 * into a standard https://icxora.com/... URL that Hermes URL() parses reliably.
 */
function normalizeIncomingUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('icxstudios://')) {
    return trimmed.replace(/^icxstudios:\/\//i, 'https://icxora.com/');
  }
  if (/^exps?:\/\//i.test(trimmed)) {
    // Strip exp(s)://host(:port)(/--)?/ prefix so pathname starts cleanly at /...
    const withoutScheme = trimmed.replace(/^exps?:\/\/[^/?#]+/i, '');
    const cleanedPath = withoutScheme.replace(/^\/--(?=\/|\?|$)/, '');
    return `https://icxora.com${cleanedPath.startsWith('/') ? cleanedPath : `/${cleanedPath}`}`;
  }
  return trimmed;
}

/**
 * Parses incoming Universal Links (https://icxora.com/...), custom scheme links
 * (icxstudios://...), and Expo Go links (exp://.../--/...) dispatched by
 * ICXORA emails, Google OAuth callbacks, and payment redirects.
 */
export function parseStudioDeepLink(
  rawUrl: string | null | undefined
): StudioDeepLinkTarget | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  try {
    const normalized = normalizeIncomingUrl(rawUrl);
    const parsed = new URL(normalized);
    const pathname = parsed.pathname.replace(/\/+$/, '');

    const verifyToken =
      parsed.searchParams.get('verify') ||
      (pathname.includes('/verify') ? parsed.searchParams.get('token') : null);
    if (verifyToken && verifyToken.trim().length > 0) {
      return { kind: 'verify_email', token: verifyToken.trim() };
    }

    const googleCode = pathname.includes('google-callback')
      ? parsed.searchParams.get('code')
      : null;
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
    // Regex fallback in case URL parser rejects a non-standard dev scheme
    const googleMatch = rawUrl.match(/google-callback[^?]*\?[^#]*\bcode=([^&#]+)/i);
    if (googleMatch?.[1]) {
      return { kind: 'google_oauth', code: decodeURIComponent(googleMatch[1]) };
    }
    const verifyMatch = rawUrl.match(/verify[^?]*\?[^#]*\b(?:token|verify)=([^&#]+)/i);
    if (verifyMatch?.[1]) {
      return { kind: 'verify_email', token: decodeURIComponent(verifyMatch[1]) };
    }
    return null;
  }
}
