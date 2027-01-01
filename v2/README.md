# Lochin Air 2

The second game, served at lochinair.com/v2. It shares no code, pictures or settings with the game in the root.

- `npx vite v2` runs it; `npm run build:server` in the root builds both (this one into `site/v2`).
- `npx vitest run --config v2/vitest.config.ts` flies all three jets: published speeds, the whole way from the hangar to the stop, and landings with keys alone.
- `tools/` made the models, the land and the hangar (Python with bpy, rasterio, scipy; the order is in each file's first lines).
- Land: contains modified Copernicus Sentinel data 2026; relief from Terrain Tiles (Mapzen, AWS). Outline of the country: Natural Earth. Fonts: Saira, Saira Stencil One, Share Tech Mono (OFL), Permanent Marker (Apache 2.0).

## People and light
- Bodies, clothes, hair and skin come from MakeHuman's core assets, which are CC0 (packages `anny` from PyPI and `makehuman-data` from npm, unpacked outside the repo; `folk_base.py` reads their place from the variable MH). `tools/folk.py chief|man|pilot 2048 bake` dresses a person and bakes one sheet of colour, occlusion/roughness/metal and normals; `tools/folkpack.mjs` thins it to a near and a far shape. In the game they are `Folk` and `Chief` in `world/people.ts`; who stands where is `STAND` in `world/things.ts`.
- `world/contact.ts`: the soft dark under jets and hangar furniture, drawn once from below while loading; `spot()` is the one under feet.
- Tone curve, exposure and the light of the sky: `world/sky.ts`. Exposure .86 belongs to that curve; materials are judged with it.
