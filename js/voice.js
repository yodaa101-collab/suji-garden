const speech = window.speechSynthesis;
let unlocked = false;
let line = '';
let spokenAt = -Infinity;

function speak(text) {
  if (!unlocked || !speech || !window.SpeechSynthesisUtterance || !text) return;
  try {
    const voices = speech.getVoices();
    const voice = voices.find(entry => /^en[-_]in$/i.test(entry.lang)) ||
      voices.find(entry => /^en[-_]/i.test(entry.lang));
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.lang = voice?.lang || 'en-IN';
    if (voice) utterance.voice = voice;
    speech.cancel();
    speech.speak(utterance);
    spokenAt = performance.now();
  } catch {
    // Voice is optional on a browser without working text-to-speech.
  }
}

export function say(text) {
  line = text;
  speak(line);
}

export function quiet() {
  line = '';
  speech?.cancel();
}

function unlock(event) {
  if (unlocked || (event.type === 'keydown' && event.key === 'Escape')) return;
  unlocked = true;
  speak(line);
}

document.addEventListener('pointerdown', unlock, true);
document.addEventListener('keydown', unlock, true);
document.addEventListener('click', unlock, true);

export function replay() {
  if (line && performance.now() - spokenAt > 150) speak(line);
}

export function speaker() {
  const button = document.createElement('button');
  button.className = 'round speaker';
  button.type = 'button';
  button.setAttribute('aria-label', 'Hear this again');
  button.innerHTML = '<span class="speaker-mark" aria-hidden="true"><i></i></span>';
  button.addEventListener('click', replay);
  return button;
}
