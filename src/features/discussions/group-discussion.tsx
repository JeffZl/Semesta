import { getTranslations } from "next-intl/server";

import { postToGroup } from "./actions";
import { ChatList } from "./chat-list";
import { LiveUpdates } from "./live-updates";
import { PostForm } from "./post-form";
import { getGroupPosts, getLiveVersion, isPostingStopped } from "./queries";
import { StoppedNote } from "./stopped-note";

type Props = { role: "student" | "lecturer"; groupId: string; path: string };

/** The thread of one group. Its members write, and the lecturer reads along. */
export async function GroupDiscussion({ role, groupId, path }: Props) {
  const version = await getLiveVersion("group", groupId);
  const [t, posts, isStopped] = await Promise.all([
    getTranslations("discussion"),
    getGroupPosts(groupId),
    isPostingStopped(),
  ]);
  const isMember = role === "student";
  return (
    <section className="flex flex-col gap-4">
      <LiveUpdates kind="group" id={groupId} version={version} seenHref={path} />
      <div>
        <h2 className="text-lg font-bold">{t("group.title")}</h2>
        <p className="text-sm text-muted-foreground">{t(isMember ? "group.memberNote" : "group.lecturerNote")}</p>
      </div>
      <ChatList
        hasPictures
        label={t("group.title")}
        empty={t(isMember ? "group.empty" : "group.emptyReader")}
        items={posts}
        canDelete={isMember ? "own" : "all"}
      />
      {!isMember ? null : isStopped ? (
        <StoppedNote />
      ) : (
        <PostForm isChat label={t("group.write")} submit={t("send")} action={postToGroup.bind(null, groupId)} />
      )}
    </section>
  );
}
