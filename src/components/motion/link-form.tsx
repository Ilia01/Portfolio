"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { EXAMPLE, showExample } from "@/lib/motion/example";
import { Failed, recordPage, type Recorded } from "@/lib/motion/record";
import { stepSays, whySays } from "@/lib/motion/says";
import type { Told, Why } from "@/lib/motion/steps";

export type FormHandle = {
  fill: (text: string) => void;
  /** Shows a recording that was made earlier. `land` brings its sheet in. */
  example: (land: () => Promise<void>) => void;
  /** Calls off whatever is running, without a word to him. */
  stop: () => void;
};
type Watch = Parameters<typeof recordPage>[1];

export function LinkForm({
  ref,
  onSheet,
  onTold,
  onFocus,
  onBusy,
}: {
  ref?: Ref<FormHandle>;
  onSheet: (r: Recorded) => Promise<void>;
  onTold: (e: Told) => void;
  onFocus: () => void;
  /** what's running, if anything */
  onBusy?: (with_: "" | "example" | "recording") => void;
}) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  /** the example is running: the field stays open, and a link in it comes first */
  const [shown, setShown] = useState(false);
  const run = useRef<AbortController>(null);
  const since = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => run.current?.abort(), []);

  const show = (on: boolean) => {
    setShown(on);
    onBusy?.(on ? "example" : "");
  };
  const stop = () => {
    run.current?.abort();
    setBusy("");
    if (shown) show(false);
  };
  /** The example makes way for whatever is typed, and he clears up. */
  const drop = () => {
    if (!shown) return;
    stop();
    onTold({ t: "drop" });
  };

  /** Follows a recording, a new one or the example, and passes on everything it says. */
  const follow = async (
    host: string,
    first: string,
    record: (w: Watch) => Promise<() => Promise<void>>,
    says = stepSays,
  ) => {
    run.current?.abort();
    setNote("");
    setBusy(first);
    onTold({ t: "sent", host });
    const { signal } = (run.current = new AbortController());
    try {
      const land = await record({
        signal,
        onStep: (step, progress) => {
          setBusy(says(step));
          onTold({ t: "step", step, progress });
        },
        onShot: (image, y) => onTold({ t: "shot", image, y }),
      });
      await land();
    } catch (err) {
      if (signal.aborted) return;
      fail(err instanceof Failed ? err.why : "broke");
    }
    if (!signal.aborted) setBusy("");
  };

  useImperativeHandle(ref, () => ({
    fill: (text) => {
      drop();
      setUrl(text);
      setNote("");
      input.current?.focus({ preventScroll: true });
      onTold({ t: "typed" });
    },
    example: (land) => {
      if (busy) return;
      show(true);
      void follow(
        EXAMPLE.host,
        "This is my portfolio being recorded, the short version.",
        async (w) => {
          await showExample(w);
          return land;
        },
        // the real one warns that it takes a minute. This one doesn't
        (s) => (s.at === "camera" ? "Getting the camera out." : stepSays(s)),
      ).finally(() => show(false));
    },
    stop,
  }));

  const fail = (why: Why) => {
    setNote(whySays[why]);
    onTold({ t: "fail", why });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy && !shown) return;
    const typed = url.trim();
    let full: URL;
    try {
      full = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
      if (!full.hostname.includes(".")) throw 0;
    } catch {
      // he is busy with the example, so only the note says it
      if (shown) setNote(whySays[typed ? "link" : "empty"]);
      else fail(typed ? "link" : "empty");
      input.current?.focus({ preventScroll: true });
      return;
    }
    since.current = e.timeStamp;
    setShown(false);
    onBusy?.("recording");
    void follow(
      full.hostname.replace(/^www\./, ""),
      "Sending the link.",
      async (w) => {
        const recorded = await recordPage(full.href, w);
        return async () => {
          await onSheet(recorded);
          recorded.settle();
        };
      },
    ).finally(() => run.current?.signal.aborted || onBusy?.(""));
  };

  const recording = !!busy && !shown;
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
          readOnly={recording}
          aria-describedby="ms-note"
          onChange={(e) => {
            drop();
            setUrl(e.target.value);
            if (note) setNote("");
            onTold({ t: "typed" });
          }}
        />
        <button
          type={recording ? "button" : "submit"}
          onPointerDown={() => !busy && onTold({ t: "press" })}
          onClick={(e) => {
            if (!recording) return;
            // or it sends the form again as the one it's about to be
            e.preventDefault();
            // the second half of a double click on Record it
            if (e.timeStamp - since.current < 600) return;
            stop();
            onBusy?.("");
            onTold({ t: "drop" });
            input.current?.focus({ preventScroll: true });
          }}
        >
          {recording ? "Cancel" : "Record it"}
        </button>
      </div>
      <p id="ms-note" role="status" data-quiet={(!busy && !note) || undefined}>
        {note ||
          busy ||
          "Try a site whose animation you like. You’ll see how each part of it moves, frame by frame, and you can change the timing and copy the code."}
      </p>
    </form>
  );
}
