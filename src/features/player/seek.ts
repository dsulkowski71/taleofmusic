"use client";

/**
 * Moves an embedded player to a moment of the recording, using each platform's official
 * widget API. The API scripts are loaded only when the visitor asks to listen from a moment.
 */

type MixcloudWidget = {
  ready: Promise<void>;
  play: () => Promise<void>;
  seek: (seconds: number) => Promise<boolean>;
  setVolume: (volume: number) => Promise<void>;
  events: {
    progress: {
      on: (listener: (position: number, duration: number) => void) => void;
      off: (listener: (position: number, duration: number) => void) => void;
    };
  };
};
type SoundCloudWidget = {
  bind: (event: string, listener: (event?: { currentPosition?: number }) => void) => void;
  unbind: (event: string) => void;
  seekTo: (milliseconds: number) => void;
  play: () => void;
  setVolume: (volume: number) => void;
};
declare global {
  interface Window {
    Mixcloud?: { PlayerWidget: (iframe: HTMLIFrameElement) => MixcloudWidget };
    SC?: {
      Widget: ((iframe: HTMLIFrameElement) => SoundCloudWidget) & {
        Events: { READY: string; PLAY_PROGRESS: string };
      };
    };
  }
}

const scripts = new Map<string, Promise<void>>();

export function loadScript(src: string): Promise<void> {
  let loading = scripts.get(src);
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scripts.delete(src);
        reject(new Error(`Could not load ${src}`));
      };
      document.head.append(script);
    });
    scripts.set(src, loading);
  }
  return loading;
}

/** For YouTube the embed itself takes the start time (the bar reloads it). */
export function youtubeFrom(embedUrl: string, seconds: number): string {
  const url = new URL(embedUrl);
  url.searchParams.set("start", String(Math.max(0, Math.floor(seconds))));
  url.searchParams.set("autoplay", "1");
  // Lets the site's volume slider talk to the player.
  url.searchParams.set("enablejsapi", "1");
  return url.toString();
}

export async function seekEmbed(
  platform: "mixcloud" | "soundcloud",
  iframe: HTMLIFrameElement,
  seconds: number,
): Promise<void> {
  const at = Math.max(0, Math.floor(seconds));
  if (platform === "mixcloud") {
    await loadScript("https://widget.mixcloud.com/media/js/widgetApi.js");
    const widget = window.Mixcloud?.PlayerWidget(iframe);
    if (!widget) return;
    await widget.ready;
    // Mixcloud seeks only within what is playing, so start first.
    await widget.play();
    if (!(await widget.seek(at))) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await widget.seek(at);
    }
    return;
  }
  await loadScript("https://w.soundcloud.com/player/api.js");
  const SC = window.SC;
  if (!SC) return;
  const widget = SC.Widget(iframe);
  const go = () => {
    widget.seekTo(at * 1000);
    widget.play();
  };
  widget.bind(SC.Widget.Events.READY, go);
  go();
}

/**
 * Reports the playing position (seconds) of an embed through the platform's player API, so the
 * playlist can move on when a track's time in the set is over. Returns a stop function.
 */
export function watchProgress(
  platform: "youtube" | "soundcloud" | "mixcloud",
  iframe: HTMLIFrameElement,
  onTime: (seconds: number) => void,
): () => void {
  let stopped = false;
  if (platform === "youtube") {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow || typeof event.data !== "string") return;
      try {
        const data = JSON.parse(event.data) as { event?: string; info?: { currentTime?: number } };
        if (data.event === "infoDelivery" && typeof data.info?.currentTime === "number") {
          onTime(data.info.currentTime);
        }
      } catch {
        // Not a player message.
      }
    };
    const listen = () =>
      iframe.contentWindow?.postMessage(
        JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
        "https://www.youtube-nocookie.com",
      );
    window.addEventListener("message", onMessage);
    iframe.addEventListener("load", listen);
    const timers = [500, 2000, 5000].map((ms) => window.setTimeout(listen, ms));
    return () => {
      window.removeEventListener("message", onMessage);
      iframe.removeEventListener("load", listen);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }
  if (platform === "soundcloud") {
    let widget: SoundCloudWidget | null = null;
    loadScript("https://w.soundcloud.com/player/api.js")
      .then(() => {
        const SC = window.SC;
        if (stopped || !SC) return;
        widget = SC.Widget(iframe);
        widget.bind(SC.Widget.Events.PLAY_PROGRESS, (event) => {
          if (typeof event?.currentPosition === "number") onTime(event.currentPosition / 1000);
        });
      })
      .catch(() => {});
    return () => {
      stopped = true;
      if (widget && window.SC) widget.unbind(window.SC.Widget.Events.PLAY_PROGRESS);
    };
  }
  let widget: MixcloudWidget | null = null;
  const listener = (position: number) => onTime(position);
  loadScript("https://widget.mixcloud.com/media/js/widgetApi.js")
    .then(async () => {
      const found = window.Mixcloud?.PlayerWidget(iframe);
      if (!found || stopped) return;
      await found.ready;
      if (stopped) return;
      widget = found;
      widget.events.progress.on(listener);
    })
    .catch(() => {});
  return () => {
    stopped = true;
    widget?.events.progress.off(listener);
  };
}
