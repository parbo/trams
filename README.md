# Trams

A Göteborg tram-driving game in development. See the [development plan](DEVELOPMENT_PLAN.md).

The first implementation is an offline route importer and inspection map. Python 3.11+ is required; the importer has no external dependencies. Two real weekday trips, a map snapshot and ground-reference profiles are pinned in the repository. Generate the outbound inspection:

```powershell
python -m route_tools build --config data/line2/outbound.json --gtfs data/line2/snapshots/selected-trips-20261216.gtfs.zip --osm data/line2/snapshots/corridor-20261216-v2.osm.gz --out build/line2-outbound
Start-Process build/line2-outbound/inspection.html
python -m unittest discover -s tests -v
```

Use `inbound.json` with a separate output directory for the opposite direction. These packs remain drafts: track details and adoption of the rail-height profile need review. Platform sides have been checked against city and OSM geometry. The inspector shows the city rail reference separately from ground heights. Driving controls are not implemented yet. Read the [route pipeline guide](docs/ROUTE_PIPELINE.md) for the synthetic demo, trip discovery, source pinning and terrain sampling.

A pinned OSM corridor snapshot and separate direction proposals are now included. Generate the real map survey (without a timetable or verified heights):

```powershell
python -m route_tools survey --osm data/line2/snapshots/corridor-20261216-v2.osm.gz --origin-lat 57.7025402 --origin-lon 11.9648784 --proposal data/line2/outbound.proposal.json --out build/line2-outbound-survey
Start-Process build/line2-outbound-survey/inspection.html
```

See the [map data notice](data/line2/NOTICE.md) and [development status](docs/PROGRESS.md). Neither the real-data survey nor the synthetic demo is a drivable game.

The [headless Rust simulation](sim/README.md) is also implemented. Rust 1.88+ is required for this part:

```powershell
cargo test --manifest-path sim/Cargo.toml
```

It covers driving/braking, grades, doors, passenger dwell, scripted signals, stop transitions and scheduled/free-drive reporting. Browser controls and rendering are the next integration work.
