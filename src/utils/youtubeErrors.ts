export interface ParsedGoogleApiError {
  status: number;
  code: string;
  reason: string;
  message: string;
  helpUrl?: string;
}

const CONSOLE_ENABLE_YOUTUBE_URL =
  'https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=gen-lang-client-0404527630';

export function parseGoogleApiErrorPayload(
  httpStatus: number,
  payload: Record<string, unknown>,
): ParsedGoogleApiError {
  const errObj = (payload.error ?? {}) as Record<string, unknown>;
  const rawMessage = typeof errObj.message === 'string' && errObj.message.trim()
    ? errObj.message.trim()
    : `YouTube API request failed (${httpStatus})`;

  const errors = Array.isArray(errObj.errors)
    ? (errObj.errors as Array<Record<string, unknown>>)
    : [];
  const details = Array.isArray(errObj.details)
    ? (errObj.details as Array<Record<string, unknown>>)
    : [];

  const firstErrorReason = typeof errors[0]?.reason === 'string' ? errors[0].reason : '';
  const detailReason =
    details
      .map((d) => (typeof d.reason === 'string' ? d.reason : ''))
      .find(Boolean) || '';
  const reason = firstErrorReason || detailReason || (typeof errObj.status === 'string' ? errObj.status : '');

  if (httpStatus === 401) {
    return {
      status: 401,
      code: 'TOKEN_EXPIRED',
      reason: reason || 'authError',
      message: rawMessage,
    };
  }

  if (reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED') {
    return {
      status: httpStatus,
      code: 'ACCESS_NOT_CONFIGURED',
      reason,
      message: `YouTube Data API v3 is not enabled for this Google Cloud project. Google API response: ${rawMessage}`,
      helpUrl: CONSOLE_ENABLE_YOUTUBE_URL,
    };
  }

  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded') {
    return {
      status: httpStatus,
      code: 'QUOTA_EXCEEDED',
      reason,
      message: `YouTube Data API quota limit reached. Google API response: ${rawMessage}`,
    };
  }

  if (reason === 'insufficientPermissions') {
    return {
      status: httpStatus,
      code: 'INSUFFICIENT_PERMISSIONS',
      reason,
      message: `This Google account did not grant YouTube read permissions. Reconnect the account and allow YouTube access. Google API response: ${rawMessage}`,
    };
  }

  if (reason === 'youtubeSignupRequired') {
    return {
      status: httpStatus,
      code: 'NO_YOUTUBE_CHANNEL',
      reason,
      message: `This Google account does not have an active YouTube channel. Google API response: ${rawMessage}`,
    };
  }

  if (reason === 'forbidden' || reason === 'ACCESS_DENIED' || httpStatus === 403) {
    return {
      status: httpStatus,
      code: 'FORBIDDEN',
      reason: reason || 'forbidden',
      message: `YouTube API access denied (403): ${rawMessage}. Verify YouTube Data API v3 is enabled in project gen-lang-client-0404527630 and reconnect your Google account.`,
      helpUrl: CONSOLE_ENABLE_YOUTUBE_URL,
    };
  }

  return {
    status: httpStatus >= 400 && httpStatus < 600 ? httpStatus : 500,
    code: reason || 'YOUTUBE_API_ERROR',
    reason: reason || 'unknown',
    message: rawMessage,
  };
}
