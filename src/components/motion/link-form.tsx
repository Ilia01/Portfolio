"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { recordPage, Refusal } from "@/lib/motion/record";
import type { Told, Why } from "@/lib/motion/steps";
import type { Sheet } from "@/lib/motion/types";

export type FormHandle = { fill: (text: string) => void };

export function LinkForm({
  ref,
  onSheet,
  onTold,
  onFocus,
}: {
  ref?: Ref<FormHandle>;
  onSheet: (s: Sheet) => Promise<void>;
  onTold: (e: Told) => void;
  onFocus: () => void;
}) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const run = useRef<AbortController>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => run.current?.abort(), []);
  useImperativeHandle(ref, () => ({
    fill: (text) => {
      setUrl(text);
      setNote("");
      input.current?.focus({ preventScroll: true });
      onTold({ t: "typed" });
    },
  }));

  const refuse = (text: string, why: Why) => {
    setNote(text);
    onTold({ t: "fail", why });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const typed = url.trim();
    let full: string;
    try {
      full = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`)
        .href;
      if (!new URL(full).hostname.includes(".")) throw 0;
    } catch {
      refuse(
        typed
          ? "That doesn’t look like a link. It should be something like example.com."
          : "There’s no link in there yet.",
        typed ? "link" : "empty",
      );
      input.current?.focus({ preventScroll: true });
      return;
    }
    setNote("");
    setBusy("Sending the link");
    onTold({ t: "sent", host: new URL(full).hostname });
    const { signal } = (run.current = new AbortController());
    try {
      const { sheet, settle } = await recordPage(full, {
        signal,
        onProgress: (message, to) => {
          setBusy(message);
          onTold({ t: "step", step: { at: "watch" }, progress: to });
        },
      });
      if (!sheet.scenes.length) {
        refuse(
          "Nothing on that page moved while I was recording. If it’s a video or drawn on canvas, I can’t read it.",
          "still",
        );
        setBusy("");
        return;
      }
      await onSheet(sheet);
      settle();
    } catch (err) {
      if (signal.aborted) return;
      refuse(
        err instanceof Refusal
          ? err.message
          : "I couldn’t reach the recorder. Check your connection and try again.",
        err instanceof Refusal ? "broke" : "offline",
      );
    }
    setBusy("");
  };

  return (
    <form
      className="op-form"
      onSubmit={submit}
      onFocusCapture={onFocus}
      noValidate
    >
      <label className="ms-sr" htmlFor="ms-url">
        Link to a page that moves
      </label>
      <div className="op-box">
        <input
          ref={input}
          id="ms-url"
          type="url"
          autoComplete="url"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="https://"
          value={url}
          readOnly={!!busy}
          aria-describedby="ms-note"
          onChange={(e) => {
            setUrl(e.target.value);
            if (note) setNote("");
            onTold({ t: "typed" });
          }}
        />
        <button
          type="submit"
          aria-disabled={!!busy}
          onPointerDown={() => !busy && onTold({ t: "press" })}
        >
          {busy ? "Recording" : "Record it"}
        </button>
      </div>
      <p id="ms-note" role="status" data-quiet={(!busy && !note) || undefined}>
        {busy
          ? `${busy}. This can take half a minute if the page is heavy.`
          : note ||
            "Try a site with animation you like. You’ll see how each part of it moves, frame by frame, and you can change the timing and copy the code."}
      </p>
    </form>
  );
}
