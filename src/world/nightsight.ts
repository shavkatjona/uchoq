import { ShaderChunk } from 'three';

/**
 * The F-35's helmet shows its pilot the night: cameras on the jet and in the helmet amplify what little light there is and throw it
 * on the visor, switched on with the thumb (aviationtoday.com, "F-35 Gen III Helmet", 2015). Green and grainy, lamps burnt out: by judgement.
 * The materials are made only once, so the picture is told apart by its exposure, which is the same number for all of them: above four it is the amplified one,
 * and what comes after the whole number moves the grain. Only lamps burn out (`most`): white paint stays darker, or the signs cannot be read over a runway.
 */
const NAME = 'vec3 ACESFilmicToneMapping( vec3 color ) {';
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(NAME, `vec3 sighted(vec3 color, float most) {
    float seen = most * (1.0 - exp(-dot(color, vec3(0.35, 0.50, 0.15)) * floor(toneMappingExposure) / most));
    vec2 grain = floor(gl_FragCoord.xy / 2.0) + fract(toneMappingExposure) * vec2(917.0, 431.0);
    seen = max(0.0, seen + (fract(sin(dot(grain, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.045 * seen * (1.6 - seen));
    return saturate(vec3(0.20, 0.72, 0.30) * seen + vec3(0.45, 0.28, 0.40) * seen * seen * seen);
  }
  ${NAME}
  if (toneMappingExposure > 4.0) return sighted(color, 0.36);`);
/** For lamps and flames, which have colours of their own that no tone mapping touches: put behind the last line of their shader. Weaker than the rest, or a far town becomes one white band. */
export const SIGHT = `
#ifdef TONE_MAPPING
  if (toneMappingExposure > 4.0) gl_FragColor.rgb = sighted(gl_FragColor.rgb * 0.16, 1.0);
#endif
`;

export const DAYLIGHT = 1.05;
const GAIN = 11;
/** The exposure of the next picture. `still`: the grain stands as well. */
export const exposure = (amplified: boolean, still = false) => (amplified ? GAIN + (still ? 0.5 : Math.random() * 0.98) : DAYLIGHT);
