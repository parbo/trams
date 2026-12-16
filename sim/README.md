# Headless tram simulation

This crate implements a fixed-step gameplay model. Its default build has no dependencies; the optional `web` feature adds serde and wasm-bindgen for the playable browser game in `web/`.

```powershell
cargo test --manifest-path sim/Cargo.toml
cargo build --manifest-path sim/Cargo.toml --release --target wasm32-unknown-unknown
```

`Simulation::new(Route, Mode)` validates strictly increasing stop distances and service times, a finite grade profile and ordered scripted signal holds. Distances are metres, velocity is m/s, and times are seconds of the GTFS service day, including values after 24:00. A run starts stationary at the first platform at its scheduled arrival time.

`tick(Input)` always advances 20 ms. `Runner::advance(elapsed, input)` turns rendering frames into fixed ticks, caps catch-up at one second (50 fixed ticks, allowing service time to advance normally down to 1 FPS) and lets the game pause without fast-forwarding the timetable. Restart clears physics, service records, signal interventions and the frame accumulator.

The model provides traction, coasting drag, gradient forces, service/emergency braking and acceleration-rate limits. These are provisional game-tuning values, not verified M31 performance parameters. Braking takes priority over traction. Nonfinite driver inputs fall back to no traction and applied service braking. Reverse driving is not implemented.

Door commands are accepted only while stopped in the active platform's stopping window and on its assigned side. Opening and closing take time. Traction and rollback are interlocked throughout opening, boarding and closing. The dwell countdown runs only with the doors fully open, and doors cannot close before boarding finishes. Completing closure serves the stop exactly once, records passengers and moves to the next stop. Passing an unserved stop records it as missed; reaching the route end also resolves remaining missed stops. A run completes after serving the final stop or passing all stops.

Scripted signals have a path distance and either an absolute service-time release or an optional `approach_hold_s` duration. An approach hold starts once, when the tram enters the 80 m approach, and resets on restart. The browser's tutorial signal uses a ten-second approach hold. Crossing a red stop line triggers an automatic halt and a single intervention penalty; a stationary tram remains held until release. The Wasm snapshot supplies the authoritative aspect and countdown to both the lamp and HUD. This is a gameplay mechanism, not a recreation of Göteborg operating rules or a full signaling system.

Scheduled mode produces a report only at completion. It includes served/missed stops, stopping error, timing-point punctuality, braking comfort and signal interventions. Intermediate GTFS interpolated times must be passed with `timing_point: false`. For served timing points, departure is recorded when the tram first moves after closing; the final stop uses arrival because no departure is required. Free drive retains the schedule and service mechanics but has no scored report.

The tests cover door and dwell interlocks, holding on grades, moving-door rejection, service versus emergency stopping, signal holding/release, serving and missing stops, route completion, restart, nonfinite data and matching results across frame rates. `python tools/game.py prepare` builds the web feature and matching wasm-bindgen bindings. `node web/tests/wasm-smoke.mjs` then completes both real corridors in scheduled and free-drive modes using the actual Wasm module.
