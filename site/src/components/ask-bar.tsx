import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** The question box, with a microphone where the browser can listen.
    Speech goes through the browser's own speech-to-text. */
export function AskBar({
  initial,
  onAsk,
  busy,
  autoFocus,
}: {
  initial?: string;
  onAsk: (text: string) => void;
  busy?: boolean;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(initial ?? "");
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState("");
  const rec = useRef<SpeechRecognitionLike | null>(null);
  const heard = useRef("");
  const Recognition =
    typeof window !== "undefined"
      ? (window.SpeechRecognition ?? window.webkitSpeechRecognition)
      : undefined;

  useEffect(() => setText(initial ?? ""), [initial]);
  useEffect(() => () => rec.current?.abort(), []);

  const listen = () => {
    if (!Recognition) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new Recognition();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = false;
    heard.current = "";
    setMicError("");
    r.onresult = (e) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i]![0].transcript;
      heard.current = said;
      setText(said);
    };
    r.onerror = (e) => {
      setMicError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "The microphone is blocked for this site. Allow it in the browser's site settings, or type instead."
          : e.error === "no-speech"
            ? "Nothing was heard. Try again, or type instead."
            : "Speech recognition stopped. Type instead, or try again.",
      );
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
      const said = heard.current.trim();
      if (said) onAsk(said);
    };
    rec.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex max-w-2xl gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onAsk(text.trim());
        }}
      >
        <Input
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            listening
              ? "Listening…"
              : "Ask in your own words, e.g. article 41 of the code of obligations"
          }
          aria-label="Ask for an act, an article or a connection"
        />
        {Recognition && (
          <Button
            type="button"
            variant="outline"
            onClick={listen}
            aria-pressed={listening}
            aria-label={listening ? "Stop listening" : "Speak your question"}
            className={cn("w-10 shrink-0 px-0", listening && "border-destructive text-destructive")}
          >
            {listening ? <Square aria-hidden /> : <Mic aria-hidden />}
          </Button>
        )}
        <Button type="submit" disabled={busy} className="shrink-0">
          {busy ? "Reading…" : "Ask"}
        </Button>
      </form>
      {micError && (
        <p role="alert" className="text-sm text-destructive">
          {micError}
        </p>
      )}
    </div>
  );
}
