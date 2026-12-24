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

## Street life and driver interactions

**Road traffic.** Run ambient cars on mapped streets in both directions. Respect access, one-way tags and rail clearance. Check bends, hills, adjoining road segments, pause and restart. For future crossing traffic, add junction priorities and traffic lights before allowing cars onto the tramway.

**Terrain and parks.** Use city elevation samples along the entire route and across Slottsskogen. Keep rail decks separate from the ground beneath them. Check for gaps from exterior view and place mapped trees in Kungsparken and Slottsskogen.

**Pedestrians and bell.** People walk along pavements, approach platforms and cross the rails at marked crossings and other mapped pedestrian paths. Start at Brunnsparken. Use the track geometry and tram speed to identify a crossing conflict early enough for the driver to react. At some crossings a distracted pedestrian requires a bell warning. Hold **B** or the cab bell control to operate an electromechanical repeating bell. The first strike is immediate. Further strikes continue while held, with a mechanical clack and overlapping metallic decay. Releasing the control stops new strikes and lets the last strike fade. Use a distinct sound from the door buzzer. Stop the repeat on pause, loss of focus or restart.

Make the reaction visible from the cab. Someone about to step onto the rails looks up and waits. Someone already crossing continues to the nearest safe edge. Other pedestrians keep walking. The driver must brake and yield while the path is occupied. Teach the warning in a repeatable scenario, including a visual indication when sound is muted. Test timely, late and missed warnings, a person already on the tracks, and an empty crossing.

**Other tram lines.** Populate shared rails with scheduled trams from other Göteborg lines as well as Line 2. Identify common directed track edges from route relations and check each service against the same GTFS date. Preserve each tram's line number, colour, destination, stop pattern and timetable. Show it joining, following, stopping and diverging at the correct junctions. Start with one shared central section where the player can follow another line and see it turn away. Render the connecting tracks so the transition is visible. Use separate tracks for opposing traffic and enforce spacing, platform occupancy and junction reservations. A delay should propagate to following traffic. Test from both directions and from a mid-route chapter.

**Switch indicator lights.** Place small trackside indicator lights at switches, visible from the approaching cab. They show which way the blades are actually set. Drive the lights, rendered blades and the tram's path from the same confirmed switch position. A route request alone must never change the indication. Check the symbols, mounting positions and sightlines against Göteborg references before modeling them. Test every available direction from the cab, including a failed automatic change and a successful manual change.

**Occasional automatic switch failures.** Most switches set automatically. Occasionally a switch stays aligned for the wrong branch. The indicator lights continue to show that branch, giving the driver a visible cue to stop. Provide a repeatable practice event and a seeded failure schedule for normal runs. Keep the affected junction reserved throughout recovery, including when another line approaches.

1. Stop before the switch, secure the tram and inspect the indicated route.
2. Take the portable switch lever from its holder **inside the tram**. Show the empty holder and the lever in the driver's hand.
3. Exit the cab and walk to the switch carrying the lever. From exterior view, follow the driver in third person. Allow V to change between first and third person on foot. Keep the driver's orbit and zoom separate from the tram's camera.
4. Insert the carried lever, move the blades to the correct branch and verify that the indicator lights now show the intended direction. Remove the lever and carry it back to the tram.
5. Re-enter the cab, return the lever to its holder and resume when the route is clear.

Track the same lever through every step. It cannot appear at the switch by itself or be used while still on board. Keep the tram stationary while the driver is outside. Allow the driver to go back for a forgotten lever. Test an ordinary automatic change, a forced failure, attempting to use the switch empty-handed, returning to the cab with the lever, and restarting mid-recovery. Verify that no lever is duplicated or lost and no conflicting tram enters the junction. This sequence is a simplified game mechanic.

## Building surfaces and animated water

**Building textures.** Give street-facing buildings textured façades, windows, entrances, roofs and ground-floor shopfronts. Use original or redistributable materials with recorded provenance. Match texture scale to metres and floor heights, vary nearby buildings, and hand-author recognizable frontage around Brunnsparken. Share texture atlases and use mipmaps for distant blocks. Check for stretched windows, seams, flicker and abrupt changes when scenery chunks load.

**Animated water.** Animate Göta älv and the city canals within their mapped shorelines. Combine broad moving ripples, finer wind detail and shifting reflections under the overcast sky. Keep banks, islands and bridge structures fixed. Use a shared world-space animation clock so waves meet across chunk boundaries, pause with the game and resume without jumping. Inspect the river from the cab and exterior camera on Hisingsbron in both directions. Check canal edges, distant shimmer and frame time at 1080p.

## Driver feedback and acceptance checks

- **Camera and waterfront checks (2, 3).** Test the 20 cm seat setback and 80° cab setting on a phone. Check pinch and ± zoom in exterior view. Inspect the stone quays at Brunnsparken and on both banks of Göta älv. Check the Hisingsbron car ramps from both directions and resolve overlapping street surfaces at the southern junction.
- **M31 controls and rear visibility (2, 3).** Keep the accessible tap controls. Enable spring return by default, with the controller on the left and door buttons on the right. Check the right-side mirror at curved platforms from the cab. Enable live door views by default as a game aid. Verify that only the mirror runs when that aid is off, and stop the auxiliary feeds when the doors close. See [the cab research notes](docs/PROGRESS.md#m31-cab-reference).

- **Läppstiftet (3).** Place Lilla Bommen 1 beside the bridge with its stepped red and white façades, angled crown and rooftop lookout. Verify its outline from both approaches and keep the generic building visible only as a loading fallback.
- **Swedish pronunciation (3).** Restore “Nästa hållplats” before upcoming stops and keep the initial platform separate. Review soft consonants, vowel length and compound stress against local feedback, especially Domkyrkan and Brunnsparken.

- **Look controls (2, 5).** Drag right to look right and down to look down. Orbit around the tram or walking driver in exterior view. Check independent axis reversal, saved preferences, pointer cancellation and immediate response after hitting a pitch limit.

- **Domkyrkan (3).** Match the west façade and clock to the cathedral photograph, preserve the columned entrance, pale brick and copper roof, and verify the view from both platforms. Find oblique references for the side bays and apse to replace reused front details.

- **Building flicker (3, 4).** Resolve overlapping mapped buildings and their parts before streaming. Check for duplicate outward-facing edges across tile boundaries in all four packs. Keep distinct neighbouring buildings with shared party walls. Inspect the result as the camera moves past Nordstan and Centralhuset.

- **Rail alignment (2, 4).** Drive distance along the track with the existing traction and brakes. Derive each car's pose directly from its bogies and articulation, with no free roll. Test both directions at speed on tight curves, grades and transitions through due south. Check the cab, exterior, simplified model and other trams.
- **Additional landmarks (3, 4).** Use the [cab sightline shortlist](docs/BUILDING_SOURCES.md#landmark-shortlist-from-the-drivers-seat) to prioritize Platinan and Hôtel Eggers, followed by Sveahuset and Glasiären. Verify silhouettes and street-level details on both approaches.
- **More route landmarks (3, 4).** Model Slottsskogsvallen with its track and grandstand, Pedagogen A–C beside Grönsakstorget, and Gustav Adolfs torg with the Gustav II Adolf statue. Use photographs and mapped footprints. Check views from both directions and remove overlapping generic scenery.
- **Surface flicker (3, 4).** Separate the terrain, paved areas, roads, track beds and steel rails in the depth buffer. Check moving cab and exterior views, hills, street crossings and grade-separated approaches.
- **Photographic façades (3).** Start with the Brunnsparken entrance to Nordstan and an address-matched frontage on Östra Hamngatan. Use [the source register](docs/BUILDING_SOURCES.md) to verify viewpoint, attribution and licence for each wall. Inspect window scale and seams at street level and exclude baked-in pedestrians and vehicles.
- **Gamepad driving (2, 5).** Support standard browser layouts with left-stick look, right-stick or trigger traction and braking, camera and zoom, doors, bell, map, emergency brake and manual switch operation. Verify a physical controller on the hosted site, including neutral on connection, partial pressure, braking priority, interruption and disconnect.
- **Touch driving (2, 5).** Provide thumb-sized controls in portrait and landscape, including coast, emergency braking, the repeating bell and switch recovery. Keep the track visible and the next stop readable. Test drag look, interrupted holds, pause and restart without a keyboard.
- **Swedish announcements (3).** Use a Swedish speech model for every stop in both directions. Check names with a Swedish speaker, document voice provenance, handle devices without an installed Swedish voice, and prevent speech after mute, pause or restart.
- **Platform passengers (2, 5).** Let riders step off first, then let waiting passengers board through open right-hand doors. Use the actual stopping position and service clock. Check short dwells, early close attempts, pausing, restarting and both termini from outside.
- **Optional quick switch recovery (5).** Keep the full lever sequence playable. Offer a shortcut once stopped and braked at clear points, including partway through recovery. Finish with the correct indicator, driver in the cab, lever stowed and brakes applied. Verify that neither speed nor conflicting traffic can bypass the interlock.

## Milestones

| Milestone | Work | Ready when |
| --- | --- | --- |
| 1. Route and data | Pin one weekday trip per direction, check terms, assemble the track graph and output an inspection map. | The first section has continuous track, verified stop order and platform sides, and a plausible elevation profile across the bridge. The importer can reproduce it from the pinned inputs. |
| 2. First playable run | Build the cab camera, traction and braking, doors, passenger dwell, a scripted signal hold, map, tutorial and restart. Use simple geometry at first. | A new player can complete Grönsakstorget → Frihamnen on keyboard from a hosted URL, serving each scheduled stop. Repeatable tests cover stopping, interlocks and route transitions. |
| 3. Göteborg art and sound | Finish one tram, hand-model the key street scenes, texture buildings, animate water, add Swedish announcements, tune braking and dwell, and profile scenery loading. | Someone familiar with Göteborg can recognize Brunnsparken and Hisingsbron from the cab. Textures and water remain continuous through scenery loads. Aim for 60 FPS at 1080p on a recorded reference laptop and verify the run on the target browsers. |
| 4. Full Line 2 | Extend to both termini, verify both directions, add chapter starts and a few scheduled AI trams, then test full-length runs. | Both directions can be driven end to end. Scheduled stops and platform sides match the selected trips. Map, signals, stop logic and scenery remain consistent through a full run. |
| 5. Street operations | Introduce pedestrians, the repeating bell, scheduled services from other lines and occasional manual switch recovery. | Complete a run that requires a bell warning, following another line on shared rails and carrying the onboard lever out and back to recover a failed switch. Recheck junction safety, restart behavior and performance with all features enabled. |

Later releases can add other tram models, more service patterns and denser traffic. Reuse the route pack format for future lines.

## Weather and visibility

Keep lighting and weather independent of the service timetable. Check the same stop by day, at dusk and at night. Evening light should stay cool away from the sun. At night, check both travel directions for illuminated pavement, forward-facing headlights and red rear lamps. Streetlight locations are approximate and need a route review around bridges, stops and junctions.

In light and heavy rain, verify that water builds up on the front glass with the wipers off. Check intermittent, normal and fast sweeps while looking around. Keep the instruments, side windows and driving controls clear. Repeat on a phone and check sustained frame times on a full service.

## First implementation task

Import the selected weekday trip and create an inspection map from Grönsakstorget to Frihamnen. Mark the track path, each assigned platform and the bridge profile. Resolve ambiguous junctions and platforms before building the drivable scene.
