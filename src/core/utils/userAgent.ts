export type DeviceKind = 'mobile' | 'tablet' | 'desktop';

export interface DescribedUserAgent {
  label: string;
  kind: DeviceKind;
}

/**
 * Turn a raw HTTP User-Agent string into a short, human-readable label and
 * device form factor (`mobile`, `tablet`, `desktop`).
 */
export function describeUserAgent(ua?: string | null): DescribedUserAgent {
  const raw = (ua ?? '').trim();
  if (!raw) {
    return { label: 'Noma’lum qurilma', kind: 'desktop' };
  }

  if (/\bDart\b/i.test(raw) || /dart:io/i.test(raw)) {
    return { label: 'BilimYöl ilova', kind: 'mobile' };
  }

  let browser = '';
  if (/\bEdg(?:A|iOS)?\//i.test(raw)) {
    browser = 'Edge';
  } else if (/\bOPR\/|\bOpera\b/i.test(raw)) {
    browser = 'Opera';
  } else if (/\bSamsungBrowser\//i.test(raw)) {
    browser = 'Samsung Internet';
  } else if (/\b(?:Firefox|FxiOS)\//i.test(raw)) {
    browser = 'Firefox';
  } else if (/\b(?:Chrome|CriOS)\//i.test(raw)) {
    browser = 'Chrome';
  } else if (/\bSafari\//i.test(raw)) {
    browser = 'Safari';
  }

  let os = '';
  let kind: DeviceKind = 'desktop';
  if (/\biPad\b/i.test(raw)) {
    os = 'iPad';
    kind = 'tablet';
  } else if (/\biPhone\b|\biPod\b/i.test(raw)) {
    os = 'iPhone';
    kind = 'mobile';
  } else if (/\bAndroid\b/i.test(raw)) {
    os = 'Android';
    kind = /\bMobile\b/i.test(raw) ? 'mobile' : 'tablet';
  } else if (/\bWindows\b/i.test(raw)) {
    os = 'Windows';
    kind = 'desktop';
  } else if (/\bMac OS X\b|\bMacintosh\b/i.test(raw)) {
    os = 'macOS';
    kind = 'desktop';
  } else if (/\bCrOS\b/i.test(raw)) {
    os = 'ChromeOS';
    kind = 'desktop';
  } else if (/\bLinux\b/i.test(raw)) {
    os = 'Linux';
    kind = 'desktop';
  }

  if (browser && os) {
    return { label: `${browser} · ${os}`, kind };
  }
  if (browser) {
    return { label: browser, kind };
  }
  if (os) {
    return { label: os, kind };
  }
  return { label: 'Noma’lum brauzer', kind };
}
