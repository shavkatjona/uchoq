/** The cockpits are American: pounds of fuel and nautical miles on the panels and on the glass (github.com/NikolaiVChr/f16/wiki/HUD; fuel flow in pounds an hour: wiki.hoggitworld.com/view/Instrument_Panel). */
export const MILE = 1852, POUND = 2.20462;
export const miles = (m: number) => { const n = m / MILE; return n.toFixed(n < 9.95 ? 1 : 0); };
/** To tens, as on a counter */
export const pounds = (kg: number) => String(Math.round(kg * POUND / 10) * 10);
/** Thousands of pounds, for the small boxes */
export const kilopounds = (kg: number) => `${(kg * POUND / 1000).toFixed(1)}K`;
/** A distance beside a mark. Close by it stays in metres, because the coach counts them. */
export const range = (m: number) => (m > 950 ? `${miles(m)} NM` : `${Math.round(m / 10) * 10} m`);
/** Kilograms a minute as pounds an hour */
export const pph = (flow: number) => String(Math.round(flow * POUND * 60 / 100) * 100);
