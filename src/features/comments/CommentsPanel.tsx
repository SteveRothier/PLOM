import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { anchorComment, revealComment } from "../../editor/commentMark";
import { useEditorSession } from "../../editor/session";
import { addComment, deleteComment, listComments, setCommentResolved, type CommentRecord } from "../../services/comments";
import type { MemberRole } from "../../types/documents";
import { useCollab } from "../collab/DocumentCollab";
import { useCommentUi } from "./draft";

type Props = {
  documentId: string;
  role: MemberRole;
};

export function CommentsPanel({ documentId, role }: Props) {
  const { t } = useTranslation();
  const collab = useCollab();
  const draft = useCommentUi((state) => state.draft);
  const focusId = useCommentUi((state) => state.focusId);
  const clear = useCommentUi((state) => state.clear);
  const focus = useCommentUi((state) => state.focus);
  const [items, setItems] = useState<CommentRecord[]>([]);
  const [body, setBody] = useState("");
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [missingId, setMissingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const canResolve = role === "owner" || role === "editor";
  const userId = collab?.user?.id ?? "";

  useEffect(() => {
    let cancelled = false;
    void listComments(documentId)
      .then((next) => {
        if (!cancelled) setItems(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : t("chrome.commentFailed"));
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, collab?.commentsTick, t]);

  useEffect(() => {
    if (!focusId) return;
    const comment = items.find((item) => item.id === focusId);
    const editor = useEditorSession.getState().editor;
    if (!comment || !editor) return;
    setMissingId(revealComment(editor, comment.id, comment.quote) ? null : comment.id);
  }, [focusId, items]);

  const roots = items.filter((item) => !item.parentId);
  const open = roots.filter((item) => !item.resolvedAt);
  const resolved = roots.filter((item) => item.resolvedAt);

  async function publish(text: string, parentId: string | null) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setError("");
    const id = crypto.randomUUID();
    const quote = parentId ? "" : (draft?.quote ?? "");
    try {
      await addComment({ id, documentId, parentId, body: trimmed, quote });
      if (!parentId && draft && canResolve) {
        const editor = useEditorSession.getState().editor;
        if (editor) anchorComment(editor, id, draft.from, draft.to, draft.quote);
      }
      if (parentId) {
        setReply("");
        setReplyFor(null);
      } else {
        setBody("");
        clear();
      }
      focus(id);
      setItems(await listComments(documentId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("chrome.commentFailed"));
    }
  }

  function show(comment: CommentRecord) {
    focus(comment.id);
    const editor = useEditorSession.getState().editor;
    if (!editor) return;
    setMissingId(revealComment(editor, comment.id, comment.quote) ? null : comment.id);
  }

  return (
    <div className="space-y-4">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {draft ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void publish(body, null);
          }}
        >
          <blockquote className="border-l-2 border-accent pl-3 text-sm text-muted">{draft.quote}</blockquote>
          <textarea
            value={body}
            autoFocus
            rows={3}
            placeholder={t("chrome.commentPlaceholder")}
            aria-label={t("chrome.commentPlaceholder")}
            className="w-full resize-none rounded-lg border border-line bg-paper-raised px-3 py-2 text-sm text-ink outline-none focus-visible:border-accent"
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="flex gap-2">
            <button type="submit" className="rounded-full bg-accent px-3 py-1 text-sm text-paper-raised" disabled={!body.trim()}>
              {t("chrome.commentSend")}
            </button>
            <button type="button" className="rounded-full px-3 py-1 text-sm text-muted hover:bg-ink/5" onClick={clear}>
              {t("chrome.commentCancel")}
            </button>
          </div>
        </form>
      ) : null}
      {open.length === 0 && resolved.length === 0 && !draft ? <p className="text-sm leading-relaxed text-muted">{t("chrome.commentEmpty")}</p> : null}
      {open.map((comment) => (
        <Thread
          key={comment.id}
          comment={comment}
          replies={items.filter((item) => item.parentId === comment.id)}
          active={focusId === comment.id}
          missing={missingId === comment.id}
          canResolve={canResolve}
          canDelete={(authorId) => authorId === userId || role === "owner"}
          replyOpen={replyFor === comment.id}
          reply={reply}
          onReplyChange={setReply}
          onShow={() => show(comment)}
          onToggleReply={() => {
            setReplyFor((current) => (current === comment.id ? null : comment.id));
            setReply("");
          }}
          onSendReply={() => void publish(reply, comment.id)}
          onResolve={(next) => {
            void setCommentResolved(comment.id, next)
              .then(() => listComments(documentId))
              .then(setItems)
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("chrome.commentFailed")));
          }}
          onDelete={(id) => {
            void deleteComment(id)
              .then(() => listComments(documentId))
              .then(setItems)
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("chrome.commentFailed")));
          }}
        />
      ))}
      {resolved.map((comment) => (
        <Thread
          key={comment.id}
          comment={comment}
          replies={items.filter((item) => item.parentId === comment.id)}
          active={focusId === comment.id}
          missing={missingId === comment.id}
          canResolve={canResolve}
          canDelete={(authorId) => authorId === userId || role === "owner"}
          replyOpen={false}
          reply=""
          onReplyChange={setReply}
          onShow={() => show(comment)}
          onToggleReply={() => undefined}
          onSendReply={() => undefined}
          onResolve={(next) => {
            void setCommentResolved(comment.id, next)
              .then(() => listComments(documentId))
              .then(setItems)
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("chrome.commentFailed")));
          }}
          onDelete={(id) => {
            void deleteComment(id)
              .then(() => listComments(documentId))
              .then(setItems)
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("chrome.commentFailed")));
          }}
        />
      ))}
    </div>
  );
}

function Thread({
  comment,
  replies,
  active,
  missing,
  canResolve,
  canDelete,
  replyOpen,
  reply,
  onReplyChange,
  onShow,
  onToggleReply,
  onSendReply,
  onResolve,
  onDelete,
}: {
  comment: CommentRecord;
  replies: CommentRecord[];
  active: boolean;
  missing: boolean;
  canResolve: boolean;
  canDelete: (authorId: string) => boolean;
  replyOpen: boolean;
  reply: string;
  onReplyChange: (value: string) => void;
  onShow: () => void;
  onToggleReply: () => void;
  onSendReply: () => void;
  onResolve: (resolved: boolean) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <article className={`space-y-2 rounded-lg px-2 py-2 ${active ? "bg-accent-soft" : ""} ${comment.resolvedAt ? "opacity-70" : ""}`}>
      <button type="button" className="block w-full text-left" onClick={onShow}>
        {comment.quote ? <p className="line-clamp-3 border-l-2 border-line pl-2 text-xs text-muted">{comment.quote}</p> : null}
        <p className="mt-1 text-sm text-ink">{comment.body}</p>
        <p className="mt-1 truncate text-xs text-muted">
          {comment.authorName}
          {comment.resolvedAt ? ` · ${t("chrome.commentResolved")}` : ""}
        </p>
      </button>
      {missing ? <p className="text-xs text-muted">{t("chrome.commentMissing")}</p> : null}
      {replies.map((item) => (
        <div key={item.id} className="border-l border-line pl-3">
          <p className="text-sm text-ink">{item.body}</p>
          <p className="truncate text-xs text-muted">{item.authorName}</p>
          {canDelete(item.authorId) ? (
            <button type="button" className="text-xs text-danger" onClick={() => onDelete(item.id)}>
              {t("chrome.commentDelete")}
            </button>
          ) : null}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {!comment.resolvedAt ? (
          <button type="button" className="text-xs text-muted hover:text-ink" onClick={onToggleReply}>
            {t("chrome.commentReply")}
          </button>
        ) : null}
        {canResolve ? (
          <button type="button" className="text-xs text-muted hover:text-ink" onClick={() => onResolve(!comment.resolvedAt)}>
            {comment.resolvedAt ? t("chrome.commentReopen") : t("chrome.commentResolve")}
          </button>
        ) : null}
        {canDelete(comment.authorId) ? (
          <button type="button" className="text-xs text-danger" onClick={() => onDelete(comment.id)}>
            {t("chrome.commentDelete")}
          </button>
        ) : null}
      </div>
      {replyOpen ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            onSendReply();
          }}
        >
          <textarea
            value={reply}
            rows={2}
            placeholder={t("chrome.commentReplyPlaceholder")}
            aria-label={t("chrome.commentReplyPlaceholder")}
            className="w-full resize-none rounded-lg border border-line bg-paper-raised px-3 py-2 text-sm text-ink outline-none focus-visible:border-accent"
            onChange={(event) => onReplyChange(event.target.value)}
          />
          <button type="submit" className="rounded-full bg-accent px-3 py-1 text-sm text-paper-raised" disabled={!reply.trim()}>
            {t("chrome.commentSend")}
          </button>
        </form>
      ) : null}
    </article>
  );
}
