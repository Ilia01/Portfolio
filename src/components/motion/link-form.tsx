"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { Failed, recordPage, type Recorded } from "@/lib/motion/record";
import { stepSays, whySays } from "@/lib/motion/says";
import type { Told, Why } from "@/lib/motion/steps";

export type FormHandle = { fill: (text: string) => void };

export function LinkForm({
  ref,
  onSheet,
  onTold,
  onFocus,
}: {
  ref?: Ref<FormHandle>;
  onSheet: (r: Recorded) => Promise<void>;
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

  const fail = (why: Why) => {
    setNote(whySays[why]);
    onTold({ t: "fail", why });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const typed = url.trim();
    let full: URL;
    try {
      full = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
      if (!full.hostname.includes(".")) throw 0;
    } catch {
      fail(typed ? "link" : "empty");
      input.current?.focus({ preventScroll: true });
      return;
    }
    setNote("");
    setBusy("Sending the link.");
    onTold({ t: "sent", host: full.hostname.replace(/^www\./, "") });
    const { signal } = (run.current = new AbortController());
    try {
      const recorded = await recordPage(full.href, {
        signal,
        onStep: (step, progress) => {
          setBusy(stepSays(step));
          onTold({ t: "step", step, progress });
        },
        onShot: (image, y) => onTold({ t: "shot", image, y }),
      });
      await onSheet(recorded);
      recorded.settle();
    } catch (err) {
      if (signal.aborted) return;
      fail(err instanceof Failed ? err.why : "broke");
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
        {busy ||
          note ||
          "Try a site whose animation you like. You’ll see how each part of it moves, frame by frame, and you can change the timing and copy the code."}
      </p>
    </form>
  );
}
