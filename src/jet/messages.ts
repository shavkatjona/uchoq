import type { Flight } from '../sim/flight';

/** Everything the jet has to say, the worst first: warnings, cautions, advisories */
export function messages(f: Flight): [string, 'warning' | 'caution' | 'advisory'][] {
  const list: [string, 'warning' | 'caution' | 'advisory'][] = [];
  if (f.pullUp) list.push(['PULL UP', 'warning']);
  if (f.flameout || f.starved) list.push(['ENG FAIL', 'warning']);
  if (f.stalling) list.push(['STALL', 'warning']);
  if (f.wheelsForgotten) list.push(['GEAR UP', 'warning']);
  if (f.tooFast) list.push(['OVRSPD', 'warning']);
  if (f.gearJammed) list.push(['GEAR', 'caution']); else if (f.gearTooFast) list.push(['GEAR SPD', 'caution']);
  if (f.lowFuel) list.push(['FUEL LO', 'caution']);
  if (f.controls.brake && !f.onGround) list.push(['SPD BRK', 'advisory']);
  return list;
}
