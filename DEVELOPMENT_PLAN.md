# Trams Game — Line 2 development plan

## Game concept

Drive a Göteborg tram from the cab in a desktop browser. Take power, coast, brake into the platform, open the correct doors, let passengers board and get away on time. Show the speed, next stop and destination in the cab or HUD. Offer a route map, keyboard controls, a short tutorial and an optional end-of-run report covering stop accuracy, punctuality and braking comfort. In free drive, show the schedule without scoring it.

[Linje 82](https://linje82.erik496369.chatgpt.site/) is the reference for how quickly players can start operating a vehicle, how boarding gives each stop a purpose, and how the surroundings make a route worth repeating. Its [repository](https://github.com/erikolsson/linje-82) documents the route chart, baked scenery and layered audio. Trams Game will have its own cab, UI, world and sounds.

## Route and first playable run

Use the Västtrafik timetable valid from 13 December 2026 through 13 June 2027 as the initial setting. Build one representative scheduled trip in each direction between Axel Dahlströms Torg (Högsbotorp) and Väderilsgatan (Biskopsgården). Store the trips separately so each has its own track, platforms and stops. Pin the timetable and map snapshot in each build. [Västtrafik Line 2](https://www.vasttrafik.se/reseplanering/tidtabeller/linje/9011014500200000/)

Start with **Grönsakstorget → Frihamnen**, heading toward Biskopsgården. Select the exact trip after comparing the timetable with the regional feed, since the published stop list covers multiple service patterns. This stretch lets us test tight street curves, a shared tram junction around Brunnsparken, platform alignment, and the change in grade and view across Hisingsbron. Brunnsparken and the bridge approaches get the first hand-built scenery. [Göteborgs Stad on Hisingsbron](https://goteborg.se/wps/portal/start/goteborg-vaxer/hitta-projekt/stadsomrade-centrum/centrum/hisingsbron)

## Map and route data

| Data | Use in the game | Verification |
| --- | --- | --- |
| [Trafiklab GTFS Regional](https://www.trafiklab.se/api/gtfs-datasets/gtfs-regional/) | Select the operator, tram route, service day and trip IDs. Import ordered stops, platform IDs where provided, stop times and route shapes where available. | Reconcile both directions with the published timetable. Use shapes as a guide to select the correct tracks. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Build a connected track graph and import streets, water and building footprints for the corridor. | Review turnouts, parallel tracks, stop positions and terminal approaches against imagery or field references. Ship attribution and document licensing and redistribution terms for derived data. |
| [Göteborgs Stad elevation model](https://opengeodata.goteborg.se/files/hojdmodell/2022/hojdmodell_2022.html) and available city geodata | Build the terrain and fill gaps where suitable datasets can be redistributed. | Check terms and coordinate systems per dataset. Set rail elevations explicitly on bridge decks, approaches and underpasses. |
| Site photos, ride-throughs and original recordings | Resolve ambiguous track details and model recognizable structures, surfaces and sounds. | Record the source, date and confidence of each manual correction. Track the reuse terms of anything shipped with the game. |

Build an offline importer that projects sources into a shared metric coordinate system, then creates a local origin for rendering. Export direction-specific track paths and platform stop markers, a route overview, and scenery chunks. Use the same path for the minimap, rendered rails and tram simulation. Keep manual corrections as editable data so they survive a rebuild.

Generate an inspection map and flag broken connections, implausible geometry, platform markers off their assigned track and missing source data. Review the first corridor against current references before modeling the cab or detailed scenery. Record which details are verified and which are approximated, especially gradients, signal placement and operating rules.

## Browser implementation

- **Rendering and UI** — TypeScript, Vite and Three.js with WebGL 2. Use Blender/glTF for the tram and landmarks, and Web Audio for motor, rail, doors and city ambience. Bake shared meshes and textures ahead of time, and load scenery in chunks along the track.
- **Simulation** — A small, headless Rust crate with a fixed time step for traction, braking, gradients, door interlocks, dwell and scoring. Compile it to WebAssembly through `wasm-bindgen`. Pass driver commands into the crate and read back a compact state for the renderer. Position each bogie and articulate the tram along the track using distance in metres. If the Wasm integration slows the first playable build, prototype the driving model in TypeScript behind the same interface.
- **Delivery** — Host a static HTTPS build with bundled route packs and local settings. Start with desktop keyboard controls and test Chromium, Firefox and Safari on real hardware. Load the short route on demand and profile the first stretch before expanding scenery.

## What makes it feel like Göteborg

Model one blue-and-white tram and a legible cab. The M31 is the first candidate, subject to confirming a representative assignment for the selected trip. Spend the scenery budget where the driver looks: the curve and platforms at Brunnsparken, the change in skyline on Hisingsbron, real platform layouts and shelters, and the differences between embedded rails downtown and the approaches toward Hisingen. Use Swedish stop names and original announcements, a recorded or recreated door chime and curve squeal, and one overcast lighting setup with damp rails. [Göteborgs Spårvägar fleet](https://goteborgssparvagar.se/om-oss/sparvagnar/)

## Milestones

| Milestone | Work | Ready when |
| --- | --- | --- |
| 1. Route and data | Pin one weekday trip per direction, check terms, assemble the track graph and output an inspection map. | The first section has continuous track, verified stop order and platform sides, and a plausible elevation profile across the bridge. The importer can reproduce it from the pinned inputs. |
| 2. First playable run | Build the cab camera, traction and braking, doors, passenger dwell, a scripted signal hold, map, tutorial and restart. Use simple geometry at first. | A new player can complete Grönsakstorget → Frihamnen on keyboard from a hosted URL, serving each scheduled stop. Repeatable tests cover stopping, interlocks and route transitions. |
| 3. Göteborg art and sound | Finish one tram, hand-model the key street scenes, add Swedish announcements, tune braking and dwell, and profile scenery loading. | Someone familiar with Göteborg can recognize Brunnsparken and Hisingsbron from the cab. Aim for 60 FPS at 1080p on a recorded reference laptop and verify the run on the target browsers. |
| 4. Full Line 2 | Extend to both termini, verify both directions, add chapter starts and a few scheduled AI trams, then test full-length runs. | Both directions can be driven end to end. Scheduled stops and platform sides match the selected trips. Map, signals, stop logic and scenery remain consistent through a full run. |

Later releases can add other tram models, more service patterns, rain and night driving, and denser traffic. Reuse the route pack format for future lines.

## First implementation task

Import the selected weekday trip and create an inspection map from Grönsakstorget to Frihamnen. Mark the track path, each assigned platform and the bridge profile. Resolve ambiguous junctions and platforms before building the drivable scene.
