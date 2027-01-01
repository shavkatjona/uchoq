# Lochin Air 2

The second game, served at lochinair.com/v2. It shares no code, pictures or settings with the game in the root.

- `npx vite v2` runs it; `npm run build:server` in the root builds both (this one into `site/v2`).
- `npx vitest run --config v2/vitest.config.ts` flies all three jets: published speeds, the whole way from the hangar to the stop, and landings with keys alone.
- `tools/` made the models, the land and the hangar (Python with bpy, rasterio, scipy; the order is in each file's first lines).
- Land: contains modified Copernicus Sentinel data 2026; relief from Terrain Tiles (Mapzen, AWS). Outline of the country: Natural Earth. Fonts: Saira, Saira Stencil One, Share Tech Mono (OFL), Permanent Marker (Apache 2.0).
