# Trams

A Göteborg tram-driving game. [Try the early version](https://goteborg-line-two-trams.par-bohrarper.chatgpt.site) (sign in with the owner's ChatGPT account).

The playable corridor covers **Grönsakstorget ↔ Frihamnen**, with five stops in either direction, real pinned route data, a Rust/Wasm driving model and simplified scenery. The full route, finished tram models, detailed landmarks and sound remain in development. See the [development plan](DEVELOPMENT_PLAN.md) and [current status](docs/PROGRESS.md).

## Play locally

Install Python 3.11+, Node 22.12+ and Rust 1.88+ with `rustup target add wasm32-unknown-unknown`. The build helper obtains local npm/wasm-bindgen tools if missing; the first build requires internet access.

```powershell
python tools/game.py dev
```

Open the printed local URL. For a production build, run `python tools/game.py build`; output is `web/dist/`.

**Controls:** W/S step the power/brake handle; A coasts; hold Space for emergency braking. E opens right doors, O left doors, C closes them after boarding. V switches cab/exterior; drag to look around; scroll zooms outside; double-click centres the view. M toggles the map, H opens help, R restarts and Escape pauses.

## Checks and route inspection

```powershell
python -m unittest discover -s tests -q
cargo test --manifest-path sim/Cargo.toml --features web
python tools/game.py prepare
node web/tests/wasm-smoke.mjs
```

The Wasm smoke check completes both real corridors in scheduled and free-drive modes. The [route pipeline guide](docs/ROUTE_PIPELINE.md) explains offline inspection, trip discovery, source pinning and terrain sampling. [Data notices](data/line2/NOTICE.md) cover OSM, GTFS and city geodata. Building heights and the tram's handling are approximations, not survey or vehicle-engineering claims.
