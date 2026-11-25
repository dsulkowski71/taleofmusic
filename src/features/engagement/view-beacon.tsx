"use client";

import { useEffect } from "react";

/** After the visitor stays 5 seconds with the page visible, counts one play of the set. */
export function ViewBeacon({ setId }: { setId: string }) {
  useEffect(() => {
    let sent = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = () => {
      if (sent) return;
      sent = true;
      const body = JSON.stringify({ setId });
      if (!navigator.sendBeacon?.("/api/views", body)) {
        void fetch("/api/views", { method: "POST", body, keepalive: true }).catch(() => {});
      }
    };
    const arm = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") timer = setTimeout(send, 5000);
    };
    arm();
    document.addEventListener("visibilitychange", arm);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", arm);
    };
  }, [setId]);
  return null;
}
