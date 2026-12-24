import { duck, audible } from './sound.js';
import { button } from './ui.js';

const speech = window.speechSynthesis;
const automatic = { invitation:true, goodnight:true, question:false, clue:false, riddle:false, book:false };
const rank = v => (/^en[-_]IN$/i.test(v.lang)?16:0) +
  (/premium|natural|neural/i.test(v.name)?8:/enhanced/i.test(v.name)?4:0) +
  (v.localService?2:0) + Number(!!v.default);

export function say(kind,text,requested=false) {
  if (!(automatic[kind] || requested && automatic[kind]===false)) return;
  if (!audible() || !speech || !window.SpeechSynthesisUtterance || !text) return;
  try {
    const voice = speech.getVoices().filter(v=>/^en([-_]|$)/i.test(v.lang))
      .sort((a,b)=>rank(b)-rank(a))[0];
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.lang = voice?.lang || 'en-IN';
    if (voice) utterance.voice = voice;
    speech.cancel();
    duck(true);
    utterance.onend=utterance.onerror=()=>duck(false);
    speech.speak(utterance);
  } catch {
    // Voice is optional on a browser without working text-to-speech.
  }
}

export function quiet() {
  duck(false);
  speech?.cancel();
}

export function speaker(text) {
  const control = button('', ()=>say('question',text(),true), 'round speaker');
  control.setAttribute('aria-label', 'Hear this again');
  control.innerHTML = '<span class="speaker-mark" aria-hidden="true"><i></i></span>';
  return control;
}
