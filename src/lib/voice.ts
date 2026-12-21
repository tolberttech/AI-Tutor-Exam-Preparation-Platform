/**
 * Voice layer. Today it uses the browser's built-in speech, which costs nothing.
 * To use a paid speech provider, keep these three signatures and call your own API route instead.
 */
interface Recognition { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: () => void; start(): void; stop(): void }
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

const recognition = () => (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
export const speechSupport = () => ({ speak: "speechSynthesis" in window, listen: Boolean(recognition()) });

export function speak(markdown: string) {
  const synth = window.speechSynthesis;
  if (synth.speaking) return synth.cancel();
  const u = new SpeechSynthesisUtterance(markdown.replace(/```[\s\S]*?```/g, "").replace(/\[\d+\]/g, "").replace(/[*_#`$\\|>]/g, " ").replace(/\s+/g, " "));
  u.lang = "en-GB";
  synth.speak(u);
}
export function listen(onText: (t: string) => void, onEnd: () => void) {
  const r = new (recognition()!)();
  r.lang = "en";
  r.interimResults = false;
  r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(" "));
  r.onend = r.onerror = onEnd;
  r.start();
  return () => r.stop();
}
