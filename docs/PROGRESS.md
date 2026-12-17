# Development status

The early playable corridor is [published on ChatGPT Sites](https://goteborg-line-two-trams.par-bohrarper.chatgpt.site). Site ID: `appgprj_6b22da5a96a48191aa8588abde7bc3ac`. The overall development goal remains active; finished art, audio, browser/performance coverage and full-length routes remain outstanding.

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
| Full Line 2 | Full selected schedules pinned; only this corridor is drivable | Both full routes, scheduled AI trams and end-to-end testing |

Validation: 54 Python tests; eleven Rust tests; Rust formatting and Clippy with warnings denied; production TypeScript/Vite build; actual Wasm smoke runs complete all five stops in both directions, scheduled and free drive, without missed stops or signal interventions. A separate actual-Wasm signal check verifies early red arrival, a paused countdown, release at 1 FPS and departure after green. Browser checks establish the basic interaction loop, not complete route playthrough or cross-browser performance.

After a user reported a red signal that appeared not to clear, a fast-arrival test found a 95-second wait in the original fixed timetable-based script. The tutorial now uses a ten-second approach hold. The HUD countdown and rendered aspect come from the simulation snapshot; slow frames retain normal service-time progress down to 1 FPS, and losing focus shows an explicit pause dialog. The exact conditions of the user's original Firefox run were not captured, so this is not a claim to have reproduced that entire incident. Door commands are also queued until the next fixed tick, with persistent command feedback.

Both route packs pass the recorded scene gates. The 404 m OSM bridge edge has an explicit per-edge review rather than a relaxed global threshold. Resampling preserves the city reference's height peak above 16 m inside that edge. Ground reference samples retain their original source-node association; GTFS marker positions retain their documented approximation.

The initial local preview timed out while running inside the restricted sandbox. Restarting the identical Vite build with host networking produced HTTP 200 and a working browser view. On 2026-12-17 the Site was already public. The version 3 browser check deliberately passed the first stops at full power to test the reported signal delay. The HUD counted down from ten seconds at 80 m, showed six seconds at the automatic stop, then showed green and movement past the line.

The browser now offers four chapter starts per direction. The Wasm check completed all 16 combinations of chapter, direction and mode. Local browser checks covered starting at Nils Ericsonsplatsen and switching to inbound Brunnsparken via pause. Audio is optional. The sound toggle, boarding, pause and resume were exercised without console errors. Listening tests and Swedish voice availability remain unverified.

The plan was pushed as `b909fc3`. Implementation uses small, focused commits on `codex/line2-foundation`. [Building sources](BUILDING_SOURCES.md) and [tram asset candidates](TRAM_SOURCES.md) remain research inputs; no third-party tram mesh has been shipped.
