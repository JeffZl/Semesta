import "server-only";

import { after } from "next/server";
import { createFormatter, createTranslator } from "next-intl";
import { sendNotification, WebPushError } from "web-push";

import { createNotificationText } from "@/features/learning/notification-text";
import { DEFAULT_LOCALE, HTML_LANG, isLocale, TIME_ZONE, type Locale } from "@/i18n/locales";
import { env } from "@/lib/env";
import { isPushService } from "@/lib/push/endpoints";
import { createServiceSupabase } from "@/lib/supabase/service";

/** What public/sw.js shows. */
type PushMessage = { title: string; body: string; url: string; tag: string; lang: string };
type Target = { id: string; endpoint: string; p256dh: string; auth: string };

/** A phone that is off gets the message when it is back within the day. */
const KEEP_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 10_000;

/** Texts outside of a page, in the language of the browser that gets the message. */
async function textsFor(locale: Locale) {
  const messages = (await import(`../../../messages/${locale}.json`)).default as IntlMessages;
  return {
    app: createTranslator({ locale, messages, namespace: "app" }),
    push: createTranslator({ locale, messages, namespace: "device" }),
    notification: createNotificationText({
      t: createTranslator({ locale, messages, namespace: "notifications.messages" }),
      statuses: createTranslator({ locale, messages, namespace: "status.student" }),
      posts: createTranslator({ locale, messages, namespace: "assistants" }),
      format: createFormatter({ locale, timeZone: TIME_ZONE }),
      locale,
    }),
  };
}
type IntlMessages = typeof import("../../../messages/id.json");

/** Whether the push service took it. A browser that is gone is forgotten. */
async function send(target: Target, message: PushMessage): Promise<boolean> {
  const vapidDetails = env.vapid();
  if (!vapidDetails || !isPushService(target.endpoint)) return false;
  try {
    await sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(message),
      { vapidDetails, TTL: KEEP_SECONDS, timeout: TIMEOUT_MS },
    );
    return true;
  } catch (error) {
    const status = error instanceof WebPushError ? error.statusCode : null;
    if (status === 404 || status === 410) {
      await createServiceSupabase().from("push_subscriptions").delete().eq("id", target.id);
    } else {
      console.error("Could not send a push message:", status ?? (error as Error).message);
    }
    return false;
  }
}

/** Sends every new notification to the browsers that asked for it. The database hands out each one once. */
export async function deliverPush(): Promise<void> {
  if (!env.vapid()) return;
  const { data, error } = await createServiceSupabase().rpc("take_push_messages");
  if (error) return console.error("Could not read the push messages:", error.message);
  await Promise.all(
    data.map(async (row) => {
      const locale = isLocale(row.locale) ? row.locale : DEFAULT_LOCALE;
      const { app, notification } = await textsFor(locale);
      await send(
        { id: row.subscription_id, endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth },
        {
          title: app("name"),
          body: notification(row.message_key, row.params),
          // Marks it as read, and asks for a login when the session is over.
          url: `/api/notifications/${row.notification_id}`,
          tag: row.notification_id,
          lang: HTML_LANG[locale],
        },
      );
    }),
  );
}

/** Call after a change that may have told someone. It runs after the answer, so nobody waits for it. */
export const pushSoon = (): void => after(deliverPush);

export async function sendTest(target: Target & { locale: string }): Promise<boolean> {
  const locale = isLocale(target.locale) ? target.locale : DEFAULT_LOCALE;
  const { app, push } = await textsFor(locale);
  return send(target, { title: app("name"), body: push("testBody"), url: "/", tag: "test", lang: HTML_LANG[locale] });
}
