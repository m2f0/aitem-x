type SoundName =
  | "send"
  | "receive"
  | "click"
  | "complete"
  | "error"
  | "notification"
  | "milestone"
  | "levelup";

const STORAGE_KEY = "aiteam-sound-muted";
const BGM_KEY = "aiteam-bgm-on";

let _ctx: AudioContext | null = null;
let _muted: boolean | null = null;

function ctx(): AudioContext {
  if (!_ctx) _ctx = new AudioContext();
  return _ctx;
}

function isMuted(): boolean {
  if (_muted !== null) return _muted;
  if (typeof window === "undefined") return true;
  _muted = localStorage.getItem(STORAGE_KEY) === "1";
  return _muted;
}

export function setMuted(m: boolean) {
  _muted = m;
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY, m ? "1" : "0");
  }
  if (m) stopBgm();
}

export function getMuted(): boolean {
  return isMuted();
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = "square",
  volume = 0.08,
  delay = 0
) {
  if (isMuted()) return;
  const ac = ctx();
  if (ac.state === "suspended") ac.resume();

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, ac.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + delay + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(ac.currentTime + delay);
  osc.stop(ac.currentTime + delay + duration);
}

const sounds: Record<SoundName, () => void> = {
  send() {
    playTone(523, 0.08, "square", 0.06);
    playTone(659, 0.08, "square", 0.06, 0.06);
    playTone(784, 0.1, "square", 0.05, 0.12);
  },
  receive() {
    playTone(784, 0.06, "triangle", 0.07);
    playTone(659, 0.08, "triangle", 0.06, 0.06);
  },
  click() {
    playTone(440, 0.04, "square", 0.04);
  },
  complete() {
    playTone(523, 0.1, "square", 0.06);
    playTone(659, 0.1, "square", 0.06, 0.1);
    playTone(784, 0.1, "square", 0.06, 0.2);
    playTone(1047, 0.2, "square", 0.07, 0.3);
  },
  error() {
    playTone(200, 0.15, "sawtooth", 0.06);
    playTone(150, 0.2, "sawtooth", 0.05, 0.12);
  },
  notification() {
    playTone(880, 0.06, "triangle", 0.06);
    playTone(1100, 0.08, "triangle", 0.05, 0.08);
  },
  milestone() {
    playTone(523, 0.08, "square", 0.05);
    playTone(659, 0.08, "square", 0.05, 0.08);
    playTone(784, 0.08, "square", 0.05, 0.16);
    playTone(1047, 0.1, "square", 0.06, 0.24);
    playTone(1319, 0.1, "triangle", 0.06, 0.34);
    playTone(1568, 0.15, "triangle", 0.07, 0.44);
  },
  levelup() {
    playTone(523, 0.1, "square", 0.06);
    playTone(659, 0.1, "square", 0.06, 0.1);
    playTone(784, 0.12, "square", 0.06, 0.2);
    playTone(1047, 0.12, "triangle", 0.07, 0.32);
    playTone(1319, 0.15, "triangle", 0.07, 0.44);
    playTone(1568, 0.12, "triangle", 0.06, 0.56);
    playTone(2093, 0.25, "sine", 0.08, 0.68);
  },
};

export function playSound(name: SoundName) {
  sounds[name]?.();
}

/* ═══════════════════════════════════════════════
   Background Music - Procedural Chiptune
   ═══════════════════════════════════════════════ */

const BGM_VOL = 0.025;
const BPM = 72;
const BEAT = 60 / BPM;

// Pentatonic scale in C — dreamy, ambient, SNES-like
const MELODY_NOTES = [
  262, 294, 330, 392, 440,   // C4 D4 E4 G4 A4
  523, 587, 659, 784, 880,   // C5 D5 E5 G5 A5
];

const BASS_PATTERN = [131, 165, 131, 196, 131, 165, 131, 220]; // C3 E3 C3 G3 ...

let _bgmInterval: ReturnType<typeof setInterval> | null = null;
let _bgmGain: GainNode | null = null;
let _bgmPlaying = false;
let _bgmStep = 0;

function bgmNote(freq: number, dur: number, wave: OscillatorType, vol: number, when: number) {
  const ac = ctx();
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = wave;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(vol, when);
  g.gain.exponentialRampToValueAtTime(0.001, when + dur);
  osc.connect(g);
  g.connect(_bgmGain!);
  osc.start(when);
  osc.stop(when + dur);
}

function scheduleBgmBeat() {
  if (!_bgmPlaying || isMuted()) return;
  const ac = ctx();
  const now = ac.currentTime;

  // Bass line - steady pulse
  const bassFreq = BASS_PATTERN[_bgmStep % BASS_PATTERN.length];
  bgmNote(bassFreq, BEAT * 0.9, "triangle", BGM_VOL * 1.2, now);

  // Melody - every other beat, pick from pentatonic scale
  if (_bgmStep % 2 === 0) {
    const idx = (_bgmStep * 3 + 7) % MELODY_NOTES.length;
    bgmNote(MELODY_NOTES[idx], BEAT * 0.6, "square", BGM_VOL * 0.6, now);
  }

  // Arpeggio flourish every 8 beats
  if (_bgmStep % 8 === 0) {
    const base = MELODY_NOTES[(_bgmStep * 2) % 5];
    bgmNote(base, BEAT * 0.2, "triangle", BGM_VOL * 0.4, now + BEAT * 0.5);
    bgmNote(base * 1.25, BEAT * 0.2, "triangle", BGM_VOL * 0.35, now + BEAT * 0.65);
    bgmNote(base * 1.5, BEAT * 0.3, "triangle", BGM_VOL * 0.3, now + BEAT * 0.8);
  }

  _bgmStep++;
}

export function startBgm() {
  if (_bgmPlaying || isMuted()) return;
  const ac = ctx();
  if (ac.state === "suspended") ac.resume();

  _bgmGain = ac.createGain();
  _bgmGain.gain.value = 1;
  _bgmGain.connect(ac.destination);

  _bgmPlaying = true;
  _bgmStep = 0;
  scheduleBgmBeat();
  _bgmInterval = setInterval(scheduleBgmBeat, BEAT * 1000);

  if (typeof window !== "undefined") localStorage.setItem(BGM_KEY, "1");
}

export function stopBgm() {
  _bgmPlaying = false;
  if (_bgmInterval) {
    clearInterval(_bgmInterval);
    _bgmInterval = null;
  }
  if (_bgmGain) {
    _bgmGain.gain.exponentialRampToValueAtTime(0.001, ctx().currentTime + 0.5);
    _bgmGain = null;
  }
  if (typeof window !== "undefined") localStorage.setItem(BGM_KEY, "0");
}

export function isBgmPlaying(): boolean {
  return _bgmPlaying;
}

export function getBgmPreference(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(BGM_KEY) === "1";
}
