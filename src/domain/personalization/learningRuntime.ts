export interface LearningRuntimePort {
  isRemoteConfigured: () => boolean;
  isDemoActive: () => boolean;
}

let activePort: LearningRuntimePort = {
  isRemoteConfigured: () => false,
  isDemoActive: () => false,
};

export function configureLearningRuntime(port: Partial<LearningRuntimePort>): void {
  activePort = {
    isRemoteConfigured: port.isRemoteConfigured ?? activePort.isRemoteConfigured,
    isDemoActive: port.isDemoActive ?? activePort.isDemoActive,
  };
}

export function isRemoteMathMasteryRuntimeEnabled(): boolean {
  return activePort.isRemoteConfigured() && !activePort.isDemoActive();
}

export function isLiveServerRuntimeExpected(): boolean {
  return activePort.isRemoteConfigured() && !activePort.isDemoActive();
}
