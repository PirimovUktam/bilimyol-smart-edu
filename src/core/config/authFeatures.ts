/**
 * Controls whether Uzbekistan (+998) SMS OTP sign-in is exposed in the UI and auth actions.
 * Enabled ONLY when VITE_PHONE_AUTH_ENABLED is strictly 'true' (defaults to false).
 */
export function isPhoneAuthEnabled(): boolean {
  return import.meta.env.VITE_PHONE_AUTH_ENABLED === 'true';
}
