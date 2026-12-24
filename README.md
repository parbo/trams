# Trams

A Göteborg tram-driving game. [Try the early version](https://goteborg-line-two-trams.par-bohrarper.chatgpt.site).

Drive **Axel Dahlströms Torg ↔ Väderilsgatan** with 27 stops in each direction, or select the five-stop Grönsakstorget ↔ Frihamnen crossing. The full route uses mapped tracks, a pinned weekday timetable and an interpolated city rail profile. Scenery is sparse outside the central crossing. See the [development plan](DEVELOPMENT_PLAN.md) and [current status](docs/PROGRESS.md).

Choose **Start at** to begin at any platform before the last stop. The clock starts at the selected arrival time. Press Escape and choose **Choose another run** to change direction or starting point. On the approach to Brunnsparken, move within 80 m of the signal to start its ten-second countdown.

Select **Sound off** to enable motor, track, door and city effects and Swedish announcements. The game includes [Piper recordings](data/line2/NOTICE.md) for all 27 stops, so no Swedish voice needs to be installed. You’ll hear the departure platform by name and “Nästa hållplats” before each upcoming stop.

## Play locally

Install Blender 5.3 on PATH for the detailed exterior. Without Blender the game uses a simplified vehicle if no previously exported model exists. Install Python 3.11+, Node 22.12+ and Rust 1.88+ with `rustup target add wasm32-unknown-unknown`. The build helper obtains local npm/wasm-bindgen tools if missing; the first build requires internet access.

```powershell
python tools/game.py dev
```

Open the printed local URL. For a production build, run `python tools/game.py build`; output is `web/dist/`.

**Controls** — Hold W or Power to accelerate and release to coast. S steps up braking, A coasts and holding Space applies emergency braking. E opens the right doors, O requests the left doors and C closes them after boarding. The cab shows three live platform views during door operation. In Pause you can turn off the views, adjust the 80° cab setting or disable spring return to step the handle with W and S.

V switches between cab and exterior. Drag to look around and double-click to centre the view. Outside, scroll or pinch to zoom, or use the mobile ± buttons. M toggles the map, H opens help, R restarts and Escape pauses. Hold B for the repeating bell at Brunnsparken.

**Gamepad** — Press a button and release it with the game in focus. A standard browser mapping is required. Look with the left stick and click to centre. Push the right stick forward for power and pull back to brake, or use RT / R2 for power and LT / L2 for braking. Hold the right stick button for emergency braking. A / Cross opens, B / Circle closes, X / Square rings the bell and Y / Triangle changes view. The bumpers zoom outside. View / Share toggles the map and Start / Options pauses. At switches use D-pad up to secure or release, left for the lever, right to exit or enter and down for quick recovery. Walk with the right stick.

Choose **Switch failure** to practise manual recovery. Stop 8–30 m short, apply the brake, press K to secure the tram, L to take the lever and F to exit. Walk with W and S. At the switch press L separately to insert, throw and retrieve the lever. Walk back, press F to enter, L to stow and K to release. Press V on foot to toggle first and third person. **Follow Line 5** starts at Frihamnen with a scheduled tram ahead.

**Weather and visibility** — Choose the time of day and weather at startup or in Pause. The timetable stays on service time. In rain, tap **Wipers** in the cab, press **J** or use **D-pad left** to cycle through Off, Intermittent, Normal and Fast. When the tram is secured, D-pad left handles the switch lever. The blades finish their stroke when switched off. Vehicle lights turn on automatically in low light and rain.

## Checks and route inspection

```powershell
python -m unittest discover -s tests -q
cargo test --manifest-path sim/Cargo.toml --features web
python tools/game.py prepare
node web/tests/wasm-smoke.mjs
node web/tests/service.mjs
```

The Wasm smoke check completes both real corridors in scheduled and free-drive modes. The [route pipeline guide](docs/ROUTE_PIPELINE.md) explains offline inspection, trip discovery, source pinning and terrain sampling. [Data notices](data/line2/NOTICE.md) cover OSM, GTFS and city geodata. Building heights and the tram's handling are approximations, not survey or vehicle-engineering claims.

### Measuring a drive

Press **P** at departure to show five-second frame measurements. The last line tracks average FPS and the longest browser frame interval since measurement began, with its position in metres from the route origin. Pauses are excluded. Leave the overlay enabled to include the totals in the arrival report. Restarting or toggling the overlay resets the measurement.
