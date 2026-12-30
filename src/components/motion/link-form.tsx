"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import type { Sheet } from "@/lib/motion/types";

type Job = {
  state: "waiting" | "running" | "done" | "failed";
  message?: string;
  progress?: number;
  error?: string;
  sheet?: Sheet;
};
/** Form events the character reacts to. */
export type Told =
  { t: "typed" | "press" | "wait" | "fail" } | { t: "progress"; to: number };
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
  const run = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => void run.current++, []);
  useImperativeHandle(ref, () => ({
    fill: (text) => {
      setUrl(text);
      setNote("");
      input.current?.focus({ preventScroll: true });
      onTold({ t: "typed" });
    },
  }));

  const refuse = (why: string) => {
    setNote(why);
    onTold({ t: "fail" });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const id = ++run.current;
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
      );
      input.current?.focus({ preventScroll: true });
      return;
    }
    setNote("");
    setBusy("Sending the link");
    onTold({ t: "wait" });
    try {
      const r = await fetch("/api/motion", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: full }),
      });
      const j = (await r.json()) as {
        id?: string;
        code?: string;
        error?: string;
      };
      if (j.code === "off")
        throw new Error(
          "I haven’t put the recorder online yet, so new links don’t work for now. There are two recordings further down that you can play with.",
        );
      if (!r.ok || !j.id)
        throw new Error(j.error ?? "The recorder didn’t accept that link.");
      for (;;) {
        await new Promise((res) => setTimeout(res, 700));
        if (id !== run.current) return;
        const s = (await (await fetch(`/api/motion/${j.id}`)).json()) as Job;
        if (s.state === "done" && s.sheet) {
          if (!s.sheet.scenes.length)
            throw new Error(
              "Nothing on that page moved while I was recording. If it’s a video or drawn on canvas, I can’t read it.",
            );
          onTold({ t: "progress", to: 1 });
          await onSheet(s.sheet);
          break;
        }
        if (s.state === "failed" || s.error)
          throw new Error(
            s.error ?? "That recording didn’t work. It might on a second go.",
          );
        setBusy(s.message ?? "Working");
        onTold({ t: "progress", to: s.progress ?? 0.05 });
      }
    } catch (err) {
      if (id === run.current)
        refuse(
          err instanceof Error &&
            !(err instanceof TypeError || err instanceof SyntaxError)
            ? err.message
            : "I couldn’t reach the recorder. Check your connection and try again.",
        );
    }
    if (id === run.current) setBusy("");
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
