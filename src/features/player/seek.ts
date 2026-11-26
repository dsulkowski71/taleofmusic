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
};
type SoundCloudWidget = {
  bind: (event: string, listener: () => void) => void;
  seekTo: (milliseconds: number) => void;
  play: () => void;
  setVolume: (volume: number) => void;
};
declare global {
  interface Window {
    Mixcloud?: { PlayerWidget: (iframe: HTMLIFrameElement) => MixcloudWidget };
    SC?: {
      Widget: ((iframe: HTMLIFrameElement) => SoundCloudWidget) & { Events: { READY: string } };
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
