// Pure logic (no dependencies) deciding WHO should get an alert after a queue change.

/** A patient gets the "almost your turn" alert when at most this many waiting patients are ahead. */
export const ALERT_AHEAD = 2;

export interface AlertCandidate {
  id: string;
  tokenNumber: number;
  status: 'waiting' | 'serving';
  notifiedAlmost?: boolean;
  notifiedTurn?: boolean;
}

export interface AlertTarget {
  id: string;
  kind: 'almost' | 'turn';
  /** Waiting patients ahead of this one (0 = next in line). Always 0 for "turn". */
  ahead: number;
}

/**
 * - "almost": waiting patients whose position is within `aheadLimit` and who were not alerted yet.
 * - "turn": the patient being served right now, if not alerted yet.
 * Each alert is sent once per token (the caller marks the flags atomically before sending).
 */
export function pickAlertTargets(candidates: AlertCandidate[], aheadLimit: number = ALERT_AHEAD): AlertTarget[] {
  const out: AlertTarget[] = [];

  const waiting = candidates.filter((c) => c.status === 'waiting').sort((a, b) => a.tokenNumber - b.tokenNumber);
  waiting.forEach((c, index) => {
    if (index <= aheadLimit && !c.notifiedAlmost && !c.notifiedTurn) {
      out.push({ id: c.id, kind: 'almost', ahead: index });
    }
  });

  for (const c of candidates) {
    if (c.status === 'serving' && !c.notifiedTurn) out.push({ id: c.id, kind: 'turn', ahead: 0 });
  }
  return out;
}

export function alertMessage(kind: 'almost' | 'turn', tokenNumber: number, ahead: number, clinicName: string) {
  if (kind === 'turn') {
    return {
      title: `It's your turn! Token ${tokenNumber}`,
      body: `Please go in to the doctor now - ${clinicName}.`,
    };
  }
  return {
    title: ahead === 0 ? `You are next! Token ${tokenNumber}` : `Almost your turn - Token ${tokenNumber}`,
    body:
      ahead === 0
        ? `You are next after the current patient. Please be at ${clinicName} now.`
        : `${ahead} patient${ahead === 1 ? '' : 's'} ahead of you. Please reach ${clinicName} now.`,
  };
}
