import { Color, Vector3 } from 'three';

// Early morning: a low warm sun and haze in the valley.
export const SUN_DIR = new Vector3(0.62, 0.42, -0.35).normalize();
export const SUN_COLOR = new Color(1.0, 0.87, 0.7);
export const HAZE = new Color(0.6, 0.71, 0.83);
export const ZENITH = new Color(0.1, 0.27, 0.58);
export const FOG_DENSITY = 0.00003;
