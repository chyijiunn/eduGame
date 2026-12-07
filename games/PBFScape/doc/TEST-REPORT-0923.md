# v0.92.3
- WebGL already disables CULL_FACE; Canvas faces also have no winding rejection. No redundant geometry added.
- Camera clearance 0.35 m above terrain after occlusion and smoothing. Tunnel deck floor/roof exception, fallback to vehicle position outside tunnel footprint. Bridge underside remains visible above terrain.
- AI already uses roadY for graph and height updates; no physics changes. Actual visual contact on real DEM not verified.
- Offline tests: test_0923_camera, test_09, test_091, test_092, test_0921_preview passed. No real browser, Rapier WASM or deployed city visual test.
