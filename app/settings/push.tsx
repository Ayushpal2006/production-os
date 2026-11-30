"use client";

import { useEffect, useState } from "react";
import { VAPID_PUBLIC_KEY } from "@/lib/push-key";
import { dropPush, savePush } from "../actions";

const keyBytes = () => {
  const b = atob(VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** Turns notifications on or off for this one phone or browser. */
export function PushSwitch() {
  const [state, setState] = useState<"checking" | "unsupported" | "off" | "on" | "blocked">("checking");
  const [note, setNote] = useState("");

  useEffect(() => {
    // Browser abilities are only known after the page loads, so the check runs here and reports back.
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported" as const;
      if (Notification.permission === "denied") return "blocked" as const;
      const reg = await navigator.serviceWorker.register("/sw.js");
      return (await reg.pushManager.getSubscription()) ? "on" as const : "off" as const;
    })().then(setState, () => setState("unsupported"));
  }, []);

  async function turnOn() {
    setNote("");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState("blocked");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() })).toJSON();
      const error = await savePush(sub.endpoint ?? "", sub.keys?.p256dh ?? "", sub.keys?.auth ?? "");
      if (error) return setNote(error);
      setState("on");
      setNote("Done. A test notification is on its way.");
    } catch {
      setNote("Could not turn notifications on. Try again.");
    }
  }

  async function turnOff() {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { await dropPush(sub.endpoint); await sub.unsubscribe(); }
    setState("off");
    setNote("");
  }

  return (
    <div className="mt-3">
      {state === "checking" && <p className="muted">Checking this device.</p>}
      {state === "unsupported" && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This browser cannot show notifications yet. On an iPhone, first add TSB Studio to your Home screen, then open it from there and come back to this page.
        </p>
      )}
      {state === "blocked" && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Notifications are blocked for this site. Allow them in your browser or phone settings, then reload this page.
        </p>
      )}
      {state === "off" && <button type="button" onClick={turnOn} className="btn">Turn on notifications on this device</button>}
      {state === "on" && (
        <p className="text-sm font-bold text-emerald-800">
          On for this device. <button type="button" onClick={turnOff} className="font-semibold text-slate-600 underline">Turn off</button>
        </p>
      )}
      {note && <p role="status" className="muted mt-2">{note}</p>}
    </div>
  );
}
