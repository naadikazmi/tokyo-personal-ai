type Recognition = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; abort: () => void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((event: { error: string }) => void) | null; onend: (() => void) | null };
let recognition: Recognition | null = null;
export function stopVoice() {
  recognition?.abort(); recognition = null;
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
}
export function startDictation(onText: (text: string) => void, onEnd: () => void, onError: (message: string) => void) {
  if (typeof window === 'undefined') throw new Error('Voice input requires a supported desktop browser.');
  const browser = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Constructor = browser.SpeechRecognition || browser.webkitSpeechRecognition;
  if (!Constructor) throw new Error('Speech recognition is unavailable in this browser. Try a supported Chrome or Edge browser.');
  stopVoice();
  recognition = new Constructor(); recognition.lang = 'en-US'; recognition.continuous = false; recognition.interimResults = false;
  recognition.onresult = event => onText(Array.from(event.results).map(result => result[0]?.transcript || '').join(' '));
  recognition.onerror = event => onError(`Microphone: ${event.error}`);
  recognition.onend = () => { recognition = null; onEnd(); };
  recognition.start();
}
export function speak(text: string, onEnd: () => void) {
  if (typeof window === 'undefined' || !window.speechSynthesis) throw new Error('Speech playback is unavailable in this runtime.');
  stopVoice();
  const utterance = new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g, 'Code block omitted.').slice(0, 12000));
  utterance.onend = onEnd; utterance.onerror = onEnd;
  window.speechSynthesis.speak(utterance);
}
