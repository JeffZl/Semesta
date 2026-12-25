import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { useTranslations } from "next-intl";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { ChatList } from "@/features/discussions/chat-list";
import { LiveUpdates } from "@/features/discussions/live-updates";
import { PostForm } from "@/features/discussions/post-form";
import { getLiveVersion, isPostingStopped } from "@/features/discussions/queries";
import { StoppedNote } from "@/features/discussions/stopped-note";
import { BackLink } from "@/features/learning/class-frame";
import { env } from "@/lib/env";

import { sendMessage } from "./actions";
import { ContactList } from "./contact-list";
import { ConversationList } from "./conversation-list";
import { MarkRead } from "./mark-read";
import { getContacts, getConversations, getMessages, getPerson } from "./queries";

type MessageRole = "student" | "lecturer";

export async function InboxPage({ role }: { role: MessageRole }) {
  const version = await getLiveVersion("inbox", null);
  const [t, conversations] = await Promise.all([getTranslations("messages"), getConversations()]);
  return (
    <div className="flex max-w-200 flex-col gap-6">
      <LiveUpdates kind="inbox" version={version} />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h1 className="text-xl font-bold">{t("title")}</h1>
        <Button asChild>
          <Link href={`/${role}/messages/new`}>{t("new")}</Link>
        </Button>
      </div>
      <SharedNote />
      {conversations.length > 0 ? (
        <ConversationList role={role} items={conversations} />
      ) : (
        <p className="max-w-[70ch] text-muted-foreground">{t("empty")}</p>
      )}
    </div>
  );
}

export async function NewMessagePage({ role }: { role: MessageRole }) {
  const [t, contacts] = await Promise.all([getTranslations("messages"), getContacts()]);
  return (
    <div className="flex max-w-200 flex-col gap-6">
      <BackLink href={`/${role}/messages`}>{t("back")}</BackLink>
      <div>
        <h1 className="text-xl font-bold">{t("new")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t(`who.${role}`)}</p>
      </div>
      {contacts.length > 0 ? (
        <ContactList role={role} contacts={contacts} />
      ) : (
        <p className="max-w-[70ch] text-muted-foreground">{t("nobody")}</p>
      )}
    </div>
  );
}

/** One conversation. On a desktop the others stay beside it. */
export async function ConversationPage({ role, personId }: { role: MessageRole; personId: string }) {
  const person = await getPerson(personId);
  if (!person) notFound();
  const version = await getLiveVersion("conversation", person.id);
  const [t, roles, messages, conversations, isStopped] = await Promise.all([
    getTranslations("messages"),
    getTranslations("role"),
    getMessages(person.id),
    getConversations(),
    isPostingStopped(),
  ]);
  const unread = conversations.find((item) => item.personId === person.id)?.unread ?? 0;
  const last = messages.at(-1);

  return (
    <div className="flex flex-col gap-6">
      <LiveUpdates kind="conversation" id={person.id} version={version} />
      {unread > 0 && last ? <MarkRead personId={person.id} until={last.at} /> : null}
      <BackLink href={`/${role}/messages`}>{t("back")}</BackLink>
      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="max-lg:hidden">
          {conversations.length > 0 ? (
            <ConversationList role={role} items={conversations} current={person.id} />
          ) : (
            <p className="text-muted-foreground">{t("empty")}</p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={person.name} className="size-11" />
            <div className="min-w-0">
              <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{person.name}</h1>
              <p className="text-muted-foreground">{roles(person.role)}</p>
            </div>
          </div>
          <SharedNote />
          <ChatList
            label={t("with", { name: person.name })}
            empty={t("start")}
            items={messages.map((message) => ({ ...message, author: person.name }))}
          />
          {!person.canWrite ? (
            <p className="max-w-[70ch] rounded-md border bg-surface p-4 text-muted-foreground">{t("closed")}</p>
          ) : isStopped ? (
            <StoppedNote />
          ) : (
            <PostForm isChat label={t("write")} submit={t("send")} action={sendMessage.bind(null, person.id)} />
          )}
        </div>
      </div>
    </div>
  );
}

/** Visitors share the demo accounts, so nothing written here is private. */
function SharedNote() {
  const t = useTranslations("messages");
  return env.isDemoMode() ? <p className="max-w-[70ch] text-sm text-muted-foreground">{t("shared")}</p> : null;
}
