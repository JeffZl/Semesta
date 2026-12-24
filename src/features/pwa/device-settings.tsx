"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { disablePush, enablePush, testPush } from "@/features/push/actions";
import type { PushError } from "@/features/push/errors";

import { askToInstall, isInstalled, isIos, useInstallState } from "./install";

type Props = {
  /** Null when the server has no keys for push messages. */
  publicKey: string | null;
  /** Whether this browser gets the messages of the person who is signed in. */
  isOn: boolean;
  isShared: boolean;
};

/** Installing the app and push messages, for this phone or computer only. */
export function DeviceSettings(props: Props) {
  const t = useTranslations("device");
  return (
    <section id="device" className="flex max-w-220 scroll-mt-24 flex-col gap-3">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <div className="divide-y rounded-md border bg-surface">
        <Install />
        <Push {...props} />
      </div>
    </section>
  );
}

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 p-4 md:p-6">
      <h3 className="font-medium">{title}</h3>
      {children}
    </div>
  );
}

function Install() {
  const t = useTranslations("device.install");
  const state = useInstallState();
  return (
    <Row title={t("title")}>
      <p className="max-w-[70ch] text-muted-foreground">{t(state ?? "manual")}</p>
      {state === "ready" ? <Button onClick={() => void askToInstall()}>{t("button")}</Button> : null}
    </Row>
  );
}

type Support = "ok" | "install_first" | "unsupported" | "denied";
const readSupport = (): Support => {
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
    // On an iPhone and iPad this works only in the installed app.
    return isIos() && !isInstalled() ? "install_first" : "unsupported";
  }
  return Notification.permission === "denied" ? "denied" : "ok";
};
const never = () => () => undefined;

function Push({ publicKey, isOn, isShared }: Props) {
  const t = useTranslations("device.push");
  const errors = useTranslations("errors.push");
  const support = useSyncExternalStore(never, readSupport, () => null);
  const [message, setMessage] = useState<{ error?: PushError; isSent?: boolean }>({});
  const [isPending, startTransition] = useTransition();

  const enable = () =>
    startTransition(async () => {
      setMessage({});
      if ((await Notification.requestPermission()) !== "granted") return;
      try {
        const worker = await navigator.serviceWorker.ready;
        const subscription = await worker.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey!,
        });
        const result = await enablePush(subscription.toJSON());
        if (!result.ok) setMessage({ error: result.code });
      } catch {
        // Some browsers block push messages, for example in a private window.
        setMessage({ error: "push_unsupported" });
      }
    });
  const disable = () =>
    startTransition(async () => {
      setMessage({});
      const result = await disablePush();
      if (!result.ok) return setMessage({ error: result.code });
      const worker = await navigator.serviceWorker.getRegistration();
      await (await worker?.pushManager.getSubscription())?.unsubscribe();
    });
  const test = () =>
    startTransition(async () => {
      const result = await testPush();
      setMessage(result.ok ? { isSent: true } : { error: result.code });
    });

  const problem = publicKey === null ? "off" : support === null || support === "ok" ? null : support;
  return (
    <Row title={t("title")}>
      <p className="max-w-[70ch] text-muted-foreground">
        {t(problem ?? (isOn ? "isOn" : "isOff"))}
        {problem || !isShared ? null : <span className="mt-2 block text-sm">{t("shared")}</span>}
      </p>
      {problem ? null : (
        <div className="flex flex-wrap gap-3">
          {isOn ? (
            <>
              <Button variant="outline" disabled={isPending} onClick={test}>
                {t("test")}
              </Button>
              <Button variant="outline" disabled={isPending} onClick={disable}>
                {t("disable")}
              </Button>
            </>
          ) : (
            <Button disabled={isPending || support === null} onClick={enable}>
              {t("enable")}
            </Button>
          )}
        </div>
      )}
      <p role="status" className="empty:hidden">
        {message.isSent ? t("sent") : null}
      </p>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {message.error ? errors(message.error) : null}
      </p>
    </Row>
  );
}
