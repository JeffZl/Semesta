import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { useTranslations } from "next-intl";

import { Avatar } from "@/components/avatar";
import { RunButton } from "@/features/groups/run-button";
import { BackLink, classPath, type ClassRole } from "@/features/learning/class-frame";
import { ConfirmButton } from "@/features/learning/confirm-button";
import { useDayTime } from "@/features/learning/moment";
import { getClass } from "@/features/learning/queries";
import { localized } from "@/i18n/localized";

import { answerQuestion, chooseBestAnswer, deletePost } from "./actions";
import { BestMark } from "./best-mark";
import { LiveUpdates } from "./live-updates";
import { PostForm } from "./post-form";
import { getLiveVersion, getThread, isPostingStopped, type Post } from "./queries";
import { StoppedNote } from "./stopped-note";

type Props = { role: Exclude<ClassRole, "admin">; profileId: string; classId: string; questionId: string };

/** One question and its answers. The person who asked, or the lecturer, marks the best one. */
export async function QuestionPage({ role, profileId, classId, questionId }: Props) {
  const found = await getClass(classId, role, profileId);
  if (!found) notFound();
  const version = await getLiveVersion("question", questionId).catch(() => null);
  const [thread, isStopped] = await Promise.all([getThread(found.id, questionId), isPostingStopped()]);
  if (!thread) notFound();
  const t = await getTranslations("discussion");
  const learning = await getTranslations("learning");
  const locale = await getLocale();
  const { question, answers } = thread;
  const path = classPath(role, found.id);
  const listPath = `${path}?tab=discussion`;
  const canChoose = role === "lecturer" || question.isMine;

  return (
    <div className="flex max-w-200 flex-col gap-6">
      <LiveUpdates kind="question" id={question.id} version={version} seenHref={`${path}/discussion/${question.id}`} />
      <BackLink href={listPath}>{t("back")}</BackLink>
      <article className="flex flex-col gap-3 [overflow-wrap:anywhere]">
        <div>
          <h1 className="text-xl font-bold">{question.title}</h1>
          <p className="text-muted-foreground">
            {learning("classLine", { code: localized(found.name, locale), section: found.section })}
          </p>
          <Author post={question} />
        </div>
        <p className="max-w-[70ch] whitespace-pre-line">{question.body}</p>
        {question.isMine || role === "lecturer" ? (
          <div>
            <ConfirmButton
              label={t("deleteQuestion")}
              title={t("deleteQuestionTitle")}
              body={t("deleteQuestionBody")}
              confirm={t("deleteQuestion")}
              action={deletePost.bind(null, question.id)}
              doneHref={listPath}
            />
          </div>
        ) : null}
      </article>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("answers", { count: answers.length })}</h2>
        {answers.length > 0 ? (
          <ul className="divide-y rounded-md border bg-surface">
            {answers.map((answer) => (
              <li key={answer.id} className="flex flex-col gap-3 p-4">
                {answer.isBest ? <BestMark /> : null}
                <div className="[overflow-wrap:anywhere]">
                  <p className="max-w-[70ch] whitespace-pre-line">{answer.body}</p>
                  <Author post={answer} />
                </div>
                {canChoose || answer.isMine ? (
                  <div className="flex flex-wrap items-start gap-2">
                    {canChoose ? (
                      <RunButton
                        variant="outline"
                        name={t(answer.isBest ? "unchooseOne" : "chooseOne", { name: answer.author })}
                        action={chooseBestAnswer.bind(null, question.id, answer.isBest ? null : answer.id)}
                      >
                        {t(answer.isBest ? "unchoose" : "choose")}
                      </RunButton>
                    ) : null}
                    {answer.isMine || role === "lecturer" ? (
                      <ConfirmButton
                        isIcon
                        label={t("deleteAnswer", { name: answer.author })}
                        title={t("deleteTitle")}
                        body={t("deleteBody")}
                        confirm={t("delete")}
                        action={deletePost.bind(null, answer.id)}
                      />
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t("noAnswers")}</p>
        )}
      </section>

      {isStopped ? (
        <StoppedNote />
      ) : (
        <PostForm label={t("yourAnswer")} submit={t("answer")} action={answerQuestion.bind(null, question.id)} />
      )}
    </div>
  );
}

function Author({ post }: { post: Post }) {
  const t = useTranslations("discussion");
  const dayTime = useDayTime();
  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground tabular-nums">
      <Avatar name={post.author} />
      <p>
        {t(post.isByLecturer ? "byLecturer" : post.isByAssistant ? "byAssistant" : "by", { name: post.author })}
        <span className="block">{dayTime(post.at)}</span>
      </p>
    </div>
  );
}
