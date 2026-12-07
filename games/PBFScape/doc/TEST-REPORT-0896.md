# v0.89.6
- GPS 6 action tiles + 3 native-select cycling tiles, conditional elevation controls separate. City subcategories indented, external collision last.
- Observation row: camera mode, reset, occlusion mode. Default auto, persisted locally. Building footprint/height intersection, smoothed camera distance and procedural building alpha in Canvas/WebGL. No physics changes.
- Node VM tests: intersection, above-roof miss, camera shortening, fade, restore, first-person bypass. HTML structure checked. JS syntax checked.
- Limitations: no actual browser/device or GPU visual test; GLB merged geometry is not faded, and avoidance uses OSM building footprint/height approximation, not actual GLB mesh or portal geometry. No new collision data. No live service tests.
