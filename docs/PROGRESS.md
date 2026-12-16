# Development status

The development plan is committed and pushed as `b909fc3`. This implementation is local work in progress. The overall goal remains active; no milestone is claimed complete.

| Requirement | Current evidence | Remaining work |
| --- | --- | --- |
| Pin weekday trips in both directions | Supplied feed version 2026-12-16; two full-length selected trips, small reproducible source subset and public timing-point review | Retain service-pattern distinctions when extending the drivable route |
| Connected track and inspection map | Bundled hashed OSM snapshot; reproducible outbound/inbound proposals; inspection pages use real topology | Independently review junctions, running tracks and platform geometry |
| Platform stop markers and door sides | Real GTFS platforms matched to direction-specific tracks; city Perrong and named/ref OSM platform geometry independently agree on right-side boarding at all ten assigned platforms; evidence hashes pinned | Exact stopping-board positions remain approximate |
| Bridge elevation | Ground DEM and independent city 3D rail-line reference now sampled along both paths; source rail reference rises above 16 m while ground remains separate | Adopt a reviewed rail profile with enough intermediate path points to preserve the bridge's vertical curve |
| Source pinning and attribution | GTFS CC0, city DEM CC0 and OSM ODbL provenance recorded; incomplete river/landcover polygons resolved in snapshot v2 | Continue dataset-specific review for later imagery, models and sound |
| Metric coordinates and scenery chunks | EPSG:3006 shared grid/local origin; EPSG:3007 conversion; 15 official projection controls pass within 1 mm; hashed 256 m chunks | Bake scenery meshes/textures; integrate terrain beyond the reference profile |
| First playable run | Headless Rust core implemented and tested: fixed steps, driving/braking/grades, doors, dwell, scripted signal, stop transitions, scoring/free drive and restart; Wasm target compilation passes | Browser bindings/scaffold, real route adapter, cab/map/tutorial, hosted playable build |
| Art, sound and performance | No finished assets or performance claims | Original tram/cab/landmarks/audio, recognizable Göteborg scenes, reference-laptop profiling and real target-browser tests |
| Full Line 2 | Only the first corridor has map proposals | Both full routes and verified trips, chapter starts, scheduled AI trams and end-to-end testing |

Automated checks cover calendar exceptions, late-night service times, source/hash conflicts, directed topology, platform assignment, elevation validation, multipolygon assembly, missing source geometry, scenery chunk coverage, rebuilding both pinned real corridor proposals, official projection control points, Float32 TIFF/LZW/Deflate reading, terrain/rail separation, and GTFS subsetting with parent stops and timetable comparisons. The real terrain reader also matched ImageMagick at 361 sampled pixels. These checks do not establish physical accuracy or gameplay completion.

Each real route currently reports three blockers: the overall track review, a roughly 404 m source edge on the bridge that exceeds the inspection heuristic, and the missing adopted rail-top profile. The long source edges are connected. A new city-linework comparison finds complete rail reference coverage, no ambiguous height matches, and maximum sampled grades near 5.2%. The outbound reference stays within 1.87 m of city rail lines; the inbound reference has one 3.18 m mismatch near Frihamnen that remains explicitly flagged. Platform-side evidence has been reviewed and recorded. No broken connections or source-scenery warnings remain in the current builds.

The city rail reference is shown for inspection but is not yet applied to path heights. Crucially, a single 404 m OSM segment skips the bridge's height peak: simply setting heights at the original OSM nodes would flatten that vertical curve. The shared simulation/rendering path must be resampled at the rail-profile anchors before adopting this profile. Keep the original source vertices and their evidence separate so the existing ground references and platform assignments retain their meaning.

The Python route-tool suite has 52 passing tests, and the new Rust core has nine. Rust formatting, Clippy with warnings denied and compilation for `wasm32-unknown-unknown` pass. The crate has no browser bindings yet, so its successful target build is not a browser integration claim.

The next user trial milestone is a keyboard-drivable build with clear launch instructions. The current [route pipeline](ROUTE_PIPELINE.md) produces an inspection page; it has no driving controls. [Building source research](BUILDING_SOURCES.md) and [tram asset candidates](TRAM_SOURCES.md) support later asset work.

The browser tool previously refused the local `file:` URL, so visual browser verification is still outstanding. The standalone HTML files can be opened locally by the user. Source-data acquisition and offline validation continue independently of that browser restriction.
