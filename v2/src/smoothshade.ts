import * as THREE from 'three';
/**
 * Three's own soft shadows throw five samples about at random for every dot of the screen: close to the eye, in the cockpit, the edge of a shadow then looks like a saw.
 * These four samples with weights that run smoothly from one cell of the shadow map to the next give the same width without any noise, and cost less: no sine, no cosine, one sample fewer.
 * The weights are the known ones for a tent over three cells (Ignacio Castaño, "Shadow Mapping Summary", 2013).
 */
export function smoothShadows(chunk: string): string {
  const a = chunk.indexOf('float phi = interleavedGradientNoise'), b = chunk.indexOf('* 0.2;', a); if (a < 0 || b < 0) return chunk; // another version of three: leave it as it is
  return chunk.slice(0, a) + `vec2 cell = shadowCoord.xy * shadowMapSize, mid = floor( cell + .5 ), st = cell + .5 - mid; mid -= .5;
				vec2 w0 = 3. - 2. * st, w1 = 1. + 2. * st, p0 = ( mid + ( 2. - st ) / w0 - 1. ) * texelSize, p1 = ( mid + st / w1 + 1. ) * texelSize;
				shadow = ( w0.x * w0.y * texture( shadowMap, vec3( p0, shadowCoord.z ) ) + w1.x * w0.y * texture( shadowMap, vec3( p1.x, p0.y, shadowCoord.z ) )
					+ w0.x * w1.y * texture( shadowMap, vec3( p0.x, p1.y, shadowCoord.z ) ) + w1.x * w1.y * texture( shadowMap, vec3( p1, shadowCoord.z ) ) ) * .0625;` + chunk.slice(b + 6);
}
THREE.ShaderChunk.shadowmap_pars_fragment = smoothShadows(THREE.ShaderChunk.shadowmap_pars_fragment);
