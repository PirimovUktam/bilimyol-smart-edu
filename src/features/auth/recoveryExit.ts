export function shouldSignOutOnRecoveryExit({
  isPasswordRecovery,
  done,
  hasSession,
}: {
  isPasswordRecovery: boolean;
  done: boolean;
  hasSession: boolean;
}): boolean {
  return isPasswordRecovery || done || hasSession;
}
