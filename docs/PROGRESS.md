# Development status

The early playable corridor is [published on ChatGPT Sites](https://goteborg-line-two-trams.par-bohrarper.chatgpt.site). Site ID: `appgprj_6b22da5a96a48191aa8588abde7bc3ac`. The overall development goal remains active; finished art, audio, browser/performance coverage and scheduled traffic remain outstanding.

| Requirement | Current evidence | Remaining work |
| --- | --- | --- |
| Pin weekday trips in both directions | Feed version 2026-12-16; two full-length selected trips, reproducible source subset and public timing-point review | Retain service-pattern distinctions when extending the drivable route |
| Connected track and platforms | Hashed OSM snapshot, directional topology and city-linework review; all ten door-side associations checked | Stopping boards remain approximate; resolve the known 3.18 m inbound rail-source mismatch |
| Bridge elevation | Adopted city rail-height references, 10 m driving samples plus all reference anchors; original source vertices preserved separately | Mapped/interpolated geometry is not a new survey; detailed bridge modeling remains |
| Source pinning and attribution | GTFS/city CC0 and OSM ODbL provenance; editable source database shipped with the Site | Review any later models, imagery or sound before shipping |
| Browser driving | TypeScript/Vite/Three.js and Rust/Wasm; power, braking, grades, doors, dwell, scripted signal, stop transitions, scheduled report/free drive and restart | Refine handling and feedback from user trials |
| Cab, camera and guidance | Cab/exterior switch, drag look-around in both views, exterior zoom, map, help, pause and keyboard/button controls | Detailed original cab/tram and improved tutorial presentation |
| Browser verification | Local browser smoke: boarding, door closure, departure under power, cab/exterior switching, drag in both views and pause; deployed Site publication succeeded | Full hosted playthrough and real Chromium/Firefox/Safari hardware coverage |
| Art, sound and performance | Original Blender/glTF exterior with five animated door pairs, destination displays and articulated bodies, mapped transit shelters, OSM footprint massing, source heights where present and estimated heights elsewhere; simplified bridge | Recognizable landmarks, detailed cab, audio tuning and reference-laptop profiling; no 60 FPS claim |
| Full Line 2 | Both 27-stop trips pass strict builds and scheduled/free-drive Wasm runs. Both terminal starts checked in the local browser | Scheduled AI trams, outer scenery and full browser runs |

Validation: 55 Python tests; eleven Rust tests; Rust formatting and Clippy with warnings denied; production TypeScript/Vite build; actual Wasm smoke runs complete all five stops in both directions, scheduled and free drive, without missed stops or signal interventions. A separate actual-Wasm signal check verifies early red arrival, a paused countdown, release at 1 FPS and departure after green. Browser checks establish the basic interaction loop, not complete route playthrough or cross-browser performance.

After a user reported a red signal that appeared not to clear, a fast-arrival test found a 95-second wait in the original fixed timetable-based script. The tutorial now uses a ten-second approach hold. The HUD countdown and rendered aspect come from the simulation snapshot; slow frames retain normal service-time progress down to 1 FPS, and losing focus shows an explicit pause dialog. The exact conditions of the user's original Firefox run were not captured, so this is not a claim to have reproduced that entire incident. Door commands are also queued until the next fixed tick, with persistent command feedback.

Both route packs pass the recorded scene gates. The 404 m OSM bridge edge has an explicit per-edge review rather than a relaxed global threshold. Resampling preserves the city reference's height peak above 16 m inside that edge. Ground reference samples retain their original source-node association; GTFS marker positions retain their documented approximation.

The initial local preview timed out while running inside the restricted sandbox. Restarting the identical Vite build with host networking produced HTTP 200 and a working browser view. On 2026-12-17 the Site was already public. The version 3 browser check deliberately passed the first stops at full power to test the reported signal delay. The HUD counted down from ten seconds at 80 m, showed six seconds at the automatic stop, then showed green and movement past the line.

The browser now offers four chapter starts per direction. The Wasm check completed all 16 combinations of chapter, direction and mode. Local browser checks covered starting at Nils Ericsonsplatsen and switching to inbound Brunnsparken via pause. Audio is optional. The sound toggle, boarding, pause and resume were exercised without console errors. Listening tests and Swedish voice availability remain unverified.

The plan was pushed as `b909fc3`. Implementation uses small, focused commits on `codex/line2-foundation`. [Building sources](BUILDING_SOURCES.md) and [tram asset candidates](TRAM_SOURCES.md) remain research inputs; no third-party tram mesh has been shipped.


## Full route preview

Both directions use `snapshots/line2-20261217.osm.gz` and the existing selected trips ZIP. Use the same build command as the corridor with `outbound-full.json` or `inbound-full.json` and the new map. The original city comparisons remain in the compressed review files. See the [map notice](../data/line2/NOTICE.md) for missing heights, crossings and platform conflicts. The reviews distinguish measured source coordinates from gameplay approximations.

The Wasm smoke driver serves every remaining stop from indices 0, 10 and 24 in both modes and directions on the long runs. In the browser, both terminal menus, clocks, maps and initial boarding were checked. Full-length visual and timetable playthroughs remain open. The outer districts use simplified embankments and have partial footprint coverage. The signal is located relative to Brunnsparken and the bridge relative to the river approaches, independent of route length.

## Opposing services and city surfaces

The renderer samples scheduled opposing services on matching platform sequences and ordered rail ways. The timetable contains 51 movements on the inbound track and 58 on the outbound track, including partial journeys. The inbound Frihamnen chapter shows a red Line 5 at the opposite platform. Run `node web/tests/traffic.mjs` after preparing route packs. Opposing services appear and disappear at shared-section endpoints. Same-direction services queue behind the player and one another. Only the Line 5 connection at Hisingsbron has additional track beyond the shared platforms. The fleet shares one model.

The procedural palette includes masonry, windows, storefronts and roof panels. Water uses the service clock, with ripples and approximate sky reflections. Reference-specific façades, additional shoreline geometry and a comprehensive performance check remain outstanding.

## Brunnsparken crossing and switch practice

Start at Brunnsparken in either direction. A pedestrian in orange approaches the first mapped crossing beyond the stop. Hold B or the Bell button to warn them. The mechanical bell repeats while held if sound is enabled. The pedestrian responds even when muted. Brake while the rails are occupied. The simulation enforces a last-resort stop four metres short of the crossing. Other walkers follow short loops on platforms. There is one interactive crossing per direction.

Select **Switch failure · keyboard practice** for a guaranteed event starting at Domkyrkan outbound or Brunnsparken inbound. Normal runs draw a seed on selection with a one-in-twelve chance of failure. Restarting repeats that seed. The two facing points use OpenStreetMap nodes 1386005645 and 1386002022. Amber direction strokes and the unlocked X follow [Göteborg TRI §2.8.2.3, page 46](https://sao.stadsmiljo.goteborg.se/wp-content/uploads/Trafiksakerhetsinstruktion-TRI.pdf#page=46). Mounting positions, blade geometry, protection distances and recovery steps are gameplay approximations.

Stop 8–30 m short, apply the brake and use K to secure the tram. Take the lever with L, exit with F and hold W to walk to the switch. Press L separately to insert, throw and retrieve the lever. Hold S to return, enter with F, stow with L and release with K. The walking path is constrained to the side of the track. V switches between first person and a third-person follow camera. Drag, zoom and double-click to centre the view. Returning to the cab restores the tram camera. During a failure, opposing services already inside the junction clear first. Other approaching trams queue until the player clears the area. This local reservation does not cover the rest of the network.

Run `node web/tests/bell.mjs`, `node web/tests/crossing.mjs`, `node web/tests/switch.mjs` and `node web/tests/traffic.mjs` after building. Browser checks covered a muted late warning, departure after manual recovery outbound, the unlocked X and left indication inbound, and a restart with the lever inserted. The exterior recovery was also checked through re-entry, including a change of view with the lever in the socket.

## Following Line 5

Select **Street practice** for the same start with a guaranteed switch failure after the bell exercise at Brunnsparken. Run `node web/tests/street.mjs` to exercise the browser's Wasm and street logic together. The test serves every stop on the short and full routes in both directions. It also checks the two inbound practice journeys from Frihamnen, including a Line 5 encounter and a complete return of the switch lever. Driver inputs in this test are automated. Visual and performance checks across the full route remain separate work.

Select **Follow Line 5** to start a free drive at Frihamnen at 06:43:30, 150 seconds before the scheduled Line 2 arrival. The 06:43 Line 5 to Östra Sjukhuset is already heading across Hisingsbron. Its next scheduled stop is Lilla Bommen. The mapped branch splits from Line 2 after the bridge. Nine outbound and ten inbound trips use this connection. The red panel identifies Line 5 on the common tram model.

The simulation reserves 40 m between tram fronts, including the 30.66 m vehicle length. Waiting services retain their delays. The player cannot enter the fork while a leading tram is still clearing the junction. Run `node web/tests/shared.mjs` to check spacing, platform queues and the fork in both inbound route packs. Run `node web/tests/vehicle.mjs` for roll on gradients and `node web/tests/driver.mjs` for camera and lever checks.

## Published desktop performance at 1080p

Version 39 (5ccae9e) ran in the ChatGPT in-app browser on a Windows desktop with a Ryzen 7 9700X. Windows listed a GeForce RTX 2060 and integrated Radeon graphics. The browser's active GPU was unconfirmed.

Select the full northbound route and start scheduled service at Botaniska Trädgården at 05:59. Open the doors with E and remain stationary. Press P in exterior view, wait for the results, then hide them with P. Switch to the cab with V, confirm the three door feeds are visible and press P again. Both samples used a 1920 × 1080 render canvas with 25 tiles loaded and none pending at readout.

| View | FPS | Frame interval p95 / max | Draws mean / peak | Triangles mean / peak |
| --- | ---: | ---: | ---: | ---: |
| Exterior during boarding | 60.0 | 16.8 / 16.9 ms | 875 / 901 | 472,707 / 476,857 |
| Cab after boarding, doors open | 60.0 | 16.8 / 16.9 ms | 997 / 1,501 | 416,554 / 711,833 |

On the hosted five-stop scheduled service, the cab at Grönsakstorget showed 16 loaded tiles during boarding. At 28 km/h with 159 m remaining to Domkyrkan the count reached 20, with 60.0 FPS and a 16.9 ms peak interval. One approach sample at 46 m remaining showed 59.7 FPS, 16.8 ms p95 and a 33.4 ms peak. Boarding at Domkyrkan measured 60.0 FPS. Toward Brunnsparken, tile counts changed from 16 to 20 between readings at 508 and 420 m remaining, both at 60.0 FPS.

Version 39 only reported outstanding tiles at the end of each sample, so the cause of the 33.4 ms interval is unknown. The updated profiler also records the highest pending count and longest frame interval with loading or assembly pending at either endpoint. This flags overlap with streaming without assigning causality. The rest of the drive, laptop performance and other browser engines still need separate measurements.

### Version 40 bridge drive

On the same desktop at 1920 × 1080, the hosted five-stop route was driven by keyboard from the 06:15 Nils Ericsonsplatsen chapter to Frihamnen. Press P in the cab to see the rolling five-second results. The following readings pair the latest completed window with the distance shown when it was read.

| Metres to Frihamnen | FPS | Peak pending tiles | Longest frame during streaming |
| ---: | ---: | ---: | ---: |
| 1,405 | 60.0 | 4 | 16.8 ms |
| 873 | 60.0 | 4 | 16.7 ms |
| 736 | 59.9 | 5 | 16.7 ms |
| 541 | 60.0 | 5 | 16.7 ms |

Each readout showed zero pending tiles at the end of its window and a 16.8 ms p95 interval. The final report recorded 2 of 2 stops served, 5.4 m total stopping error, 36 s timing-point error, no braking comfort penalty and no signal interventions. This chapter does not cover the Brunnsparken approach.

## Hisingsbron

`tools/model_bridge.py` builds an original closed bridge in Blender using the outbound rail profile. The centre comes from OSM paths 1363879307 and 1363879308. The glTF stores its local projection origin so the four packs can use the same structure. Geometry includes the central lift span, supports, side roads, paths, overhead equipment and the curved city viaduct. The simple deck remains available when the asset is missing. The lift does not operate.

The [architect's photographs and project description](https://dissingweitling.com/en/project/hising-bridge) informed the layout and tapered silhouette. The [city's pylon assembly notes](https://www.mynewsdesk.com/se/goteborgsstad/pressreleases/pylontopparna-monteras-paa-hisingsbron-3056033) informed the tower height. Dimensions, equipment, clearances and transitions into surrounding streets are approximate. No reference photos are distributed.

After building with Blender, run `node web/tests/bridge.mjs`. It loads the actual glTF and checks for deck support, overhead clearance and lateral obstructions along both track directions. Browser checks covered the cab and exterior crossing in both directions. The city skyline, terrain at the road approaches and shoreline need further detailing.

## Brunnsparken

Start at 06:13 outbound for B2 alongside the canal, or 06:52 inbound for C1 next to the park. Drag left in the inbound cab to look right toward Johanna. The platform signs show the selected GTFS platform code. The detailed model includes the Nordstan entrance, the opposite canal frontage, the three crossings, platform edges, connecting rails, lamps, trees, benches and a stylized fountain. The western connecting rails are scenery only.

`tools/model_park.py` projects the pinned OSM geometry into the outbound rail grid. Building details, lamp dimensions, secondary track elevations and plantings are artistic approximations. Visual references include [White Arkitekter’s park project](https://whitearkitekter.com/se/projekt/brunnsparken-goteborg/) and [Ann-Sophie Qvarnström’s 2023 Nordstan entrance photograph](https://commons.wikimedia.org/wiki/File%3AEntrance_to_Nordstan_from_Brunnsparken_in_Gothenburg.jpg). The original meshes use no photographic textures. Run `node web/tests/park.mjs` after building with Blender to check boarding surfaces and lateral clearances in all four packs.

## Frame sampling

Press P during a drive for a five-second frame sample. Frame rate is the number of animation frame intervals divided by elapsed time. The 95th percentile and maximum interval use uncapped animation timestamps. Draw and triangle counts describe the last WebGL frame of each sample. Pause and restart reset the window. Run `node web/tests/profile.mjs` to check the calculations.

On 19 December 2026 the in-app browser used a 1920 × 1080 drawing buffer against the local Vite development server. Host hardware was a Gigabyte B650I AX desktop with a Ryzen 7 9700X, GeForce RTX 2060 and integrated Radeon graphics. The browser's active adapter was not identified. Sampled windows during a run from B2 toward Frihamnen gave the following results before the overcast lighting pass.

| Scene | FPS | 95th percentile | Peak | Draws | Triangles | Loaded tiles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| B2 cab | 60.0 | 16.8 ms | 17.0 ms | 746 | 98,749 | 16 |
| B2 exterior | 60.0 | 16.8 ms | 16.9 ms | 1,235 | 242,092 | 16 |
| Nils Ericsonsplatsen cab | 60.0 | 16.8 ms | 17.0 ms | 818 | 160,235 | 20 |
| Hisingsbron exterior | 60.0 | 16.8 ms | 16.9 ms | 260 | 136,700 | 16 |

These samples measure browser callbacks. They do not measure display presentation, GPU execution time or the slowest frame across the entire route. Reference laptop and cross-browser checks remain open.

## M31 cab reference

[Statens haverikommission, SHK 2026:06, pp. 19–22](https://shk.se/download/18.1c5445f119e0959a131ba/1778566092199/SHK%202026_06%20-%20Slutrapport%20Sp%C3%A5rvagnsolycka%20i%20G%C3%B6teborg.pdf#page=20) documents the left-hand controller, right-hand door controls, foot pedal and safety grip on the M31. Figures 9–12 show the cab hardware. Forward traction returns to neutral on release. Ordinary braking is rearward and blends electrical and mechanical braking. The extreme rearward danger brake and forward panic brake are distinct. The safety grip can be maintained by hand or pedal. Passenger door release also applies mechanical braking.

The game uses a single simplified emergency command and stepped keyboard controls. Spring return starts enabled and can be disabled in Pause. Holding W or Power applies traction immediately and steps up every 0.32 seconds. Release returns to coast. Brake settings stay applied. The timing is a gameplay choice. Its instrument artwork and geometry are original approximations. The right-hand mirror renders the actual tram and platform from a fixed rearward viewpoint at up to 12 updates per simulated second. Press I on desktop to read the instruments without the driving overlay. The report discusses onboard security cameras but does not establish a driver-facing live door monitor layout. Treat any additional feeds as a game aid.

On portrait phones the default cab view uses a 92° horizontal field of view and places the horizon between the toolbar and touch controls. The Pause slider adjusts that angle relative to the 80° desktop default. The separate **Show live door cameras in cab** option starts enabled and adds three virtual platform views at up to 10 updates per simulated second. They follow the individual car sections while the doors open, remain open and close. They replace the route map temporarily and stop in exterior view. The mirror stays independent.

## Harbour and speech update

The Hisingsbron road approaches now connect to streets with widths inferred from mapped widths and lane counts. The renderer draws dashed markings directly on the asphalt. Södra Sjöfarten crosses above the six lanes of Mårten Krakowgatan, with separate walls, ramps and simplified tunnel mouths. The open cutting follows the bridge grid. Its cross section and grades are approximate. See the [map notices](../data/line2/NOTICE.md).

The local 1280 × 720 exterior crossing sample reported 60.0 FPS and a 16.8 ms 95th percentile frame interval. The northern approach showed 396 draws and 253,982 triangles. The road test checks the six lower lane centrelines at one-metre intervals and probes overlapping street surfaces against the exported ramps. These checks cover geometry, not vehicle traffic.

The central ground mesh uses 8 m city samples, a shoreline mask derived from OSM water polygons and a height limit below both rails. Vertical stone quays follow the mapped banks, with coping blocks and a darker waterline. Heights are estimated from nearby dry samples. The treatment assumes built-up banks throughout the central area. It leaves the tram's surveyed vertical alignment unchanged. Outside the centre, the full route uses a 16 m city survey grid with 4 m patches at Axel Dahlströms Torg, Botaniska and Annedalskyrkan. The grid extends across Slottsskogen. OpenStreetMap provides the tree positions there and in Kungsparken. After the terrain and overcast pass, a 1920 × 1080 cab sample on the approach from Nils Ericsonsplatsen showed 60.0 FPS with 16.8 ms at the 95th percentile, a 16.9 ms peak and 223,022 triangles on the same desktop.

Läppstiftet is included in the Hisingsbron model and was checked from both directions. The geometric ship models follow mapped waterlines. [Higab's description of Barken Viking](https://temp.higab.se/vara-hus/barken-viking/) informed the four-mast silhouette. Vessel colours, rigging and deck arrangements are approximate. Other ships use generic deckhouses.

Nordstan and Domkyrkan now use attributed photographic textures. See the [map and asset notices](../data/line2/NOTICE.md). Stop announcements use local Piper clips and an editable phoneme dictionary. Brunnsparken's short vowel is improved, though its stress still needs review with a local speaker.

## Streetlight clearance and cab visibility

Version 57 checks candidate poles against both running tracks, the branch, the current route's platforms and streamed traffic lanes, including the bridge lanes. The clearance check uses continuous segments with a vertical interval around the pole. Candidate locations remain approximate. The checks do not include building entrances or roads without simulated lanes.

Run `node web/tests/cars.mjs` to audit the route packs and `node web/tests/night.mjs` for the crossing, elevation, lamp and beam cases. The full outbound pack had 198 original candidates in the clearance margins out of 422. The revised placement moved 196 and omitted two. The full inbound pack moved 190 of 425 and omitted none. The street audit uses a simplified road height and loads all mapped traffic lanes together.

On the deployed site, the cab view from Nils Ericsonsplatsen toward Hisingsbron showed the illuminated approach and a clear track at 844 × 390. At 390 × 844, selecting heavy rain from Pause and clicking Wipers cleared two sectors of the windshield while the controls remained visible. These were browser viewport checks on desktop hardware. Physical touch input, the full crossing and sustained mobile performance still need verification.

## Restart during manual recovery

Run `node web/tests/service.mjs` to exercise the same frame function used in the browser with the shipped Wasm, spring-return traction, scheduled traffic and crossing logic. The test stops at the failed points, inserts the lever, restarts while the blades are unlocked and compares the entire simulation snapshot with the initial state. It then completes a second run with a manual throw, lever removal, return to the cab and stowage. It also checks a between-frame bell strike, shared-track limits and service at every remaining stop.

The five completed runs cover both 27-stop directions, the five-stop outbound route and the two inbound Line 5 practice starts at Frihamnen (5 and 15 stops). The test generates control inputs directly and rebuilds the street objects at restart. Browser focus, physical input and player recognition of the indicator require separate checks.
