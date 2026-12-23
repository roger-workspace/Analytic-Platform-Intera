"use client";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, X } from "lucide-react";
import {
  keyIssues,
  type PersonalList,
  type PersonalKey,
} from "@/personal-keys";
import { ProviderMark } from "./ProviderMark";

type Edit =
  | { action: "create"; service: string }
  | { action: "replace" | "delete"; item: PersonalKey };
type Action = Edit | { action: "test" | "use"; item: PersonalKey };
type Feedback = { message: string; error: boolean };

export function PersonalKeys({ keys }: { keys: PersonalList }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [sending, setSending] = useState(false);
  const [refreshing, transition] = useTransition();
  const busy = sending || refreshing;
  const router = useRouter();
  const choices = keys.services.filter(
    (s) => !keys.items.some((item) => item.service === s.id),
  );
  const current =
    edit &&
    keys.services.find(
      (s) =>
        s.id === (edit.action === "create" ? edit.service : edit.item.service),
    );
  function open(action: Edit) {
    setEdit(action);
    setFeedback(null);
    dialog.current?.showModal();
  }
  async function send(operation: Action, credential?: string) {
    if (busy) return;
    setSending(true);
    setFeedback(null);
    const target =
      operation.action === "create"
        ? { service: operation.service }
        : { id: operation.item.id, revision: operation.item.revision };
    try {
      const response = await fetch("/api/personal-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: operation.action,
          ...target,
          credential,
        }),
        redirect: "error",
        cache: "no-store",
      });
      const result = await response.json();
      if (response.ok) dialog.current?.close();
      setFeedback({ message: result.message, error: !response.ok });
      if (response.ok || !edit) transition(() => router.refresh());
    } catch {
      setFeedback({
        message: "Could not confirm the result. Refresh before trying again.",
        error: true,
      });
    } finally {
      setSending(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit || busy) return;
    const value = field.current?.value.trim();
    if (field.current) field.current.value = "";
    void send(edit, value);
  }
  const notice = feedback && (
    <p
      id="key-result"
      role={feedback.error ? "alert" : "status"}
      className="hint"
    >
      {feedback.message}
    </p>
  );
  return (
    <section className="panel personalKeys" aria-labelledby="my-keys">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 id="my-keys">My API keys</h2>
          <p>
            Keys are private to this login. Use an individual account. Demo
            reports stay separate.
          </p>
        </div>
        {choices.length > 0 && (
          <button
            type="button"
            className="secondary"
            disabled={busy || !keys.available}
            aria-haspopup="dialog"
            onClick={() => open({ action: "create", service: choices[0].id })}
          >
            <KeyRound size={16} />
            Add API key
          </button>
        )}
      </div>
      {!keys.available && (
        <p className="hint">
          API key storage is unavailable. Contact your administrator.
        </p>
      )}
      {!edit && notice}
      {keys.items.map((item) => {
        const name =
          keys.services.find((s) => s.id === item.service)?.name ??
          item.service;
        return (
          <article className="keyRow" key={item.id}>
            <div className="sourceTitle">
              <ProviderMark name={name} />
              <div>
                <h3>{name}</h3>
                <p>
                  {item.issue ? (
                    <span className="off">{keyIssues[item.issue]}</span>
                  ) : (
                    <span className="on">Connected</span>
                  )}{" "}
                  · Checked {item.checked}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className="secondary"
                disabled={busy || !keys.available}
                onClick={() => send({ action: "test", item })}
              >
                Test connection
              </button>
              <button
                className="secondary"
                disabled={busy || !keys.available}
                onClick={() => send({ action: "use", item })}
              >
                Fetch summary
              </button>
              <button
                className="secondary"
                disabled={busy || !keys.available}
                onClick={() => open({ action: "replace", item })}
              >
                Replace key
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => open({ action: "delete", item })}
              >
                Remove key
              </button>
            </div>
          </article>
        );
      })}
      <dialog
        className="manualDialog"
        aria-labelledby="key-title"
        ref={dialog}
        onCancel={(event) => {
          if (sending) event.preventDefault();
        }}
        onClose={() => setEdit(null)}
      >
        <div className="flex justify-between items-center gap-2">
          <h2 id="key-title">
            {edit?.action === "delete"
              ? "Remove key"
              : edit?.action === "replace"
                ? "Replace key"
                : "Add API key"}
          </h2>
          <button
            aria-label="Close"
            type="button"
            disabled={sending}
            onClick={() => {
              setFeedback(null);
              dialog.current?.close();
            }}
          >
            <X size={18} />
          </button>
        </div>
        {edit && (
          <form method="post" autoComplete="off" onSubmit={submit}>
            {edit.action === "create" ? (
              <>
                <label htmlFor="personal-service">Service</label>
                <select
                  id="personal-service"
                  value={edit.service}
                  disabled={sending}
                  onChange={(event) => {
                    setEdit({ action: "create", service: event.target.value });
                    setFeedback(null);
                  }}
                >
                  {choices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <p className="mt-4">
                <strong>{current?.name ?? edit.item.service}</strong>
              </p>
            )}
            {edit.action === "delete" ? (
              <p>
                This removes the saved credential from your account. To revoke
                it, visit the provider.
              </p>
            ) : (
              <>
                <label htmlFor="personal-key">{current?.field}</label>
                <input
                  key={current?.id}
                  type="password"
                  id="personal-key"
                  ref={field}
                  required
                  autoComplete="off"
                  maxLength={4096}
                  spellCheck={false}
                  autoCapitalize="none"
                  disabled={sending}
                  onChange={() => setFeedback(null)}
                  aria-invalid={!!feedback?.error}
                  aria-describedby={
                    feedback?.error ? "key-help key-result" : "key-help"
                  }
                />
                <span id="key-help">
                  {current?.hint} We verify it with the service before saving it
                  encrypted.{" "}
                  {edit.action === "replace" &&
                    "The current key stays in place if verification fails."}
                </span>
              </>
            )}
            {notice}
            <div className="formActions">
              <button
                type="button"
                className="secondary"
                disabled={sending}
                onClick={() => {
                  setFeedback(null);
                  dialog.current?.close();
                }}
              >
                Cancel
              </button>
              <button className="primary" disabled={busy}>
                {sending
                  ? "Please wait…"
                  : edit.action === "delete"
                    ? "Confirm removal"
                    : edit.action === "replace"
                      ? "Test and replace"
                      : "Test and connect"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}
