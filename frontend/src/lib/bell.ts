// Bell sound generated in the browser (Web Audio) - no audio file needed.
// Browsers only allow sound after the user has tapped something on the page, so call unlockAudio()
// from a button click (the "Turn on bell" button does this).

let ctx: AudioContext | null = null;
let alarmTimer: ReturnType<typeof setInterval> | null = null;
let unlocked = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  return ctx;
}

export async function unlockAudio(): Promise<boolean> {
  const c = getCtx();
  if (!c) return false;
  try {
    if (c.state === 'suspended') await c.resume();
    unlocked = c.state === 'running';
  } catch {
    unlocked = false;
  }
  return unlocked;
}

export const isAudioUnlocked = (): boolean => unlocked && !!ctx && ctx.state === 'running';

/** One bell strike: a few partials with a quick attack and a long exponential decay. */
function strike(c: AudioContext, at: number) {
  const partials = [
    { f: 880, g: 0.5 },
    { f: 1760, g: 0.25 },
    { f: 2640, g: 0.12 },
    { f: 3520, g: 0.06 },
  ];
  for (const p of partials) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = p.f;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(p.g, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(at);
    osc.stop(at + 1.7);
  }
}

/** Rings the bell `times` times (about 1.1 s apart). */
export function ringBell(times = 3): void {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => undefined);
  const start = c.currentTime + 0.05;
  for (let i = 0; i < times; i++) strike(c, start + i * 1.1);
}

/** Keeps ringing (3 rings every 5 s, up to 10 rounds) until stopAlarm() - used for "It's your turn". */
export function startAlarm(): void {
  stopAlarm();
  ringBell(3);
  let rounds = 1;
  alarmTimer = setInterval(() => {
    rounds += 1;
    if (rounds > 10) return stopAlarm();
    ringBell(3);
  }, 5000);
}

export function stopAlarm(): void {
  if (alarmTimer) clearInterval(alarmTimer);
  alarmTimer = null;
}
