// src/service/agoraEngine.ts
// Singleton wrapper around react-native-agora (v4.x — createAgoraRtcEngine
// API). The native module only exists in a dev-client/store build; inside
// Expo Go getAgora() returns ok:false and the call screen degrades
// gracefully (REST call lifecycle still runs, audio doesn't).

export interface AgoraEvents {
  onJoinChannelSuccess?: () => void;
  onUserJoined?: (uid: number) => void;
  onUserOffline?: (uid: number, reason: number) => void;
  onError?: (code: number, message: string) => void;
}

interface AgoraHandle {
  engine: any;
  initializedWith?: string;
}

let handle: { engine: any; initializedWith?: string } | null | undefined;
// undefined = not tried yet, null = native module unavailable (Expo Go)
// NOTE: the require is captured through an alias on purpose — Metro's
// inline-requires plugin hoists literal require() calls to the module top,
// which would evaluate the (unlinked) Agora package in Expo Go at startup.

export function getAgora(): AgoraHandle | null {
  if (handle === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const req = require;
      const agora = req('react-native-agora');
      handle = { engine: agora.createAgoraRtcEngine() };
    } catch {
      handle = null; // Expo Go — no native SDK. Audio degrades; REST lifecycle works.
    }
  }
  return handle;
}

/** Prepare the engine for one call. Returns null when audio is unavailable. */
export async function setupEngineForCall(
  cfg: { appId: string; token: string | null; channel: string; uid: number },
  handlers: AgoraEvents
): Promise<any | null> {
  const agora = getAgora();
  if (!agora) return null;
  const { engine } = agora;

  try {
    // 4.x initializes once with the app id; later calls with the same app id
    // keep the existing engine.
    if (agora.initializedWith !== cfg.appId) {
      const req = require;
      const ChannelProfileType = req('react-native-agora').ChannelProfileType;
      await engine.initialize({
        appId: cfg.appId,
        channelProfile: ChannelProfileType?.ChannelProfileLiveBroadcasting ?? 1,
      });
      agora.initializedWith = cfg.appId;
    }
    await engine.enableAudio();
    engine.setEnableSpeakerphone(true);
  } catch {
    // best-effort device setup failures shouldn't kill the call UI
  }

  engine.removeAllListeners?.('onJoinChannelSuccess');
  engine.removeAllListeners?.('onUserJoined');
  engine.removeAllListeners?.('onUserOffline');
  engine.removeAllListeners?.('onError');
  engine.addListener('onJoinChannelSuccess', () => handlers.onJoinChannelSuccess?.());
  engine.addListener('onUserJoined', (uid: number) => handlers.onUserJoined?.(uid));
  engine.addListener('onUserOffline', (uid: number, reason: number) =>
    handlers.onUserOffline?.(uid, reason)
  );
  engine.addListener('onError', (code: number, message: string) =>
    handlers.onError?.(code, message)
  );

  try {
    await engine.joinChannel(cfg.token ?? '', cfg.channel, '', cfg.uid);
  } catch (e) {
    handlers.onError?.(-1, String(e));
    return null;
  }
  return engine;
}

export async function teardownEngine(): Promise<void> {
  if (!handle) return;
  try {
    await handle.engine.leaveChannel();
    await handle.engine.stopPreview?.();
  } catch {
    // ignore teardown noise
  }
}

export function setMicMuted(muted: boolean): void {
  try {
    handle?.engine.muteLocalAudioStream(muted);
  } catch {
    // ignore
  }
}
