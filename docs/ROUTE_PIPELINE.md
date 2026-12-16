# Route importer and inspection workbench

The route toolchain runs offline with Python 3.11+ and its standard library. No JavaScript packages, map tiles, API calls or credentials are required to inspect local inputs. For the playable browser game, see the repository README.

## Try the importer

From the repository root in PowerShell:

```powershell
python tools/make_demo.py
python -m route_tools trips --gtfs build/demo-input/gtfs.zip --date 2026-12-16
python -m route_tools build --config build/demo-input/selection.json --gtfs build/demo-input/gtfs.zip --osm build/demo-input/tracks.osm --out build/demo
Start-Process build/demo/inspection.html
python -m unittest discover -s tests -v
```

The demonstration is **original synthetic test data**, with generic stop names and invented track geometry and bridge heights. It is not a map or timetable of Göteborg. Approximate evidence and the synthetic flag intentionally block readiness. The map shows track topology, direction arrows, GTFS shape guides, platform assignments and review issues. Toggle node IDs, zoom, pan and select markers to inspect assignments. Elevations remain unknown when no profile is supplied.

## Inspect the pinned Göteborg map

The repository includes two selected full-length weekday GTFS trips and their dependencies in a small source ZIP, plus a pinned OSM corridor snapshot. Published timing points have been reconciled for 2026-12-16. The first corridor is exported with editable, direction-specific selections:

```powershell
python -m route_tools build --config data/line2/outbound.json --gtfs data/line2/snapshots/selected-trips-20261216.gtfs.zip --osm data/line2/snapshots/corridor-20261216-v2.osm.gz --out build/line2-outbound
Start-Process build/line2-outbound/inspection.html
```

Use `inbound.json` and a separate output directory for the reverse direction. Both pass the recorded scene gates. The long source edge on the bridge has an explicit per-edge geometry review; the adopted city rail profile is resampled to retain its internal height peak. Platform sides are checked against city platform linework and OSM platform geometry. Exact stopping-board positions remain approximate.

The selected full trips are `141010001468542054` (Axel Dahlströms Torg 05:56 → Väderilsgatan 06:32, GTFS direction 1) and `141010001468545503` (Väderilsgatan 06:32 → Axel Dahlströms Torg 07:11, direction 0). The corridor runs Grönsakstorget 06:10 → Frihamnen 06:18 outbound, and Frihamnen 06:46 → Grönsakstorget 06:55 inbound. Both omit Drottningtorget. Intermediate GTFS times with `timepoint=0` remain explicitly marked as interpolated; they are not published timing points. `timetable-review.json` records the public comparisons and the hash of the locally retained timetable page.

For a map-only survey without the GTFS schedule:

```powershell
python -m route_tools survey --osm data/line2/snapshots/corridor-20261216-v2.osm.gz --origin-lat 57.7025402 --origin-lon 11.9648784 --proposal data/line2/outbound.proposal.json --out build/line2-outbound-survey
Start-Process build/line2-outbound-survey/inspection.html
```

The inbound map uses `data/line2/inbound.proposal.json`, origin latitude `57.7202963`, longitude `11.9600926`, and a separate output directory. It has its own running track; it is not the outbound path reversed. The paths come from ordered relation members, using their existing directed track connections. Missing ways split a relation into disconnected runs. The tool does not invent a connection through an ambiguous junction.

The snapshot contains 2,117 tram-track nodes, 204 tram ways and surrounding map features. Each corridor has five stop positions. Path proposals include at least 80 m of approach/departure padding around the source stop nodes so GTFS platform markers can be placed along the correct track instead of being clamped to path endpoints. The three originally incomplete river/landcover polygons were resolved using their complete OSM relations; the current corridor scenery import reports no missing-geometry warnings. The original, superseded snapshot is retained alongside v2. See [the data notice](../data/line2/NOTICE.md) for provenance and limitations.

Rebuild a proposal from the bundled snapshot:

```powershell
python -m route_tools propose-path --osm data/line2/snapshots/corridor-20261216-v2.osm.gz --relation-id 53646 --from-node 1570146716 --to-node 96546384 --padding-m 80 --out build/outbound-proposal.json
```

The opposite proposal uses relation `2413519`, from node `1517531715` to node `1570146707`. Source hashes are checked when overlaying a proposal on a survey.

`build/demo/route.json` is the renderer-facing route pack, `validation.json` is the machine-readable review report, and `inspection.html` is a standalone inspection page. A normal build exports drafts with exit code 0; `--strict` exports the same report but returns 2 if review blockers remain. Invalid inputs return 1. Input hashes and deterministic ordering allow byte-for-byte rebuild checks with the same Python version and inputs. Build output and private source archives are ignored by Git.

## Import a real trip

1. Download **GTFS Regional static**, operator **Västtrafik (`vt`)**, using a Trafiklab developer key. Put the original ZIP in `data/private/vt.zip`. Keep API keys outside the repository. Do not put an authenticated download URL into source metadata. The feed changes daily: retain the exact ZIP used for a build.

   HTTP compression is required by the download endpoint. With wget use `--compression=auto`; with curl use `--compressed`. A request advertising only identity encoding returned HTTP 406 during the implementation session, with an explicit instruction to allow gzip or deflate. Both clients decompress the HTTP transfer layer to produce the GTFS ZIP. Do not commit keys or download-error logs.
2. Discover eligible tram trips on the service date, including calendar exceptions:

   ```powershell
   python -m route_tools trips --gtfs data/private/vt.zip --date 2026-12-16 --contains Grönsakstorget --contains Frihamnen > build/candidates.json
   ```

   Create `build/` first if needed. This lists route, agency, trip and direction IDs, ordered stops, platform codes and times. Narrow with `--agency-id` and `--route-id` after discovery. Do not assume GTFS direction 0 means northbound. Choose one explicit scheduled trip; frequency-based trips are rejected until instance selection is implemented. Stop times after 24:00 remain on the GTFS service date. Missing numeric stop times are rejected; feed-supplied interpolated times are retained with `timepoint=0` and shown accordingly.
3. Reconcile that exact trip with the published timetable. The public stop list combines service patterns. Review which intermediate stops the chosen trip serves; do not copy all stops from the line page into a trip. Use a separate selection file and path for the reverse direction, rather than reversing outbound geometry.
4. Start with the pinned OSM snapshot above, or acquire a new XML export using `data/line2/corridor.overpass` in an Overpass client. Include referenced nodes. Store new original exports in `data/private/`. The bounding box is a starting point, not evidence that the route stays inside it. The importer accepts XML and gzip-compressed XML, not PBF or Overpass JSON. `tools/fetch_osm.py` can fetch a small map extract from OSM's main API; this acquisition step is separate from the offline build and refuses to overwrite a pinned file. Record and retain its `.source.json` sidecar. Adjacent extracts can be merged with `python -m route_tools merge-osm --osm FIRST.osm SECOND.osm --out MERGED.osm.gz`. Conflicting versions, geometry or source hashes cause an error rather than silently choosing one.
5. Inspect the graph before choosing tracks:

   ```powershell
   python -m route_tools survey --osm data/private/corridor.osm --origin-lat 57.70 --origin-lon 11.96 --out build/survey
   Start-Process build/survey/inspection.html
   ```

   Toggle node IDs and select nodes. The survey does not select a route. Connectivity comes from shared OSM node IDs, never proximity; crossings and parallel tracks do not merge just because their coordinates are close. `oneway:tram` overrides `oneway`, including `-1`. OSM does not encode every operating restriction: junction and running-direction review remains necessary.
6. Copy `data/line2/corridor.template.json` to a direction-specific selection file. Populate IDs from the selected trip and `expected_stop_names` with its independently checked corridor stops. Set `path_nodes` to every consecutive node along the chosen directed OSM path. This explicit sequence keeps junction choices editable and reproducible. It must include the first and last platform positions. Record dated evidence for the track and timetable reviews. `confidence` is `unverified`, `approximate` or `verified`; only `verified` passes.
7. Assign each GTFS stop ID to one directed path edge and record the door side **relative to travel**. A GTFS platform code such as `B2` is not a door side. Example:

   ```json
   "platforms": {
     "GTFS_STOP_ID": {
       "edge": ["OSM_NODE_FROM", "OSM_NODE_TO"],
       "side": "right",
       "source": "Field reference or licensed reference URL with notes",
       "date": "2026-12-16",
       "confidence": "verified"
     }
   }
   ```

   GTFS stop coordinates are projected onto the assigned segment for a stop marker. The offset is retained and flagged above 35 m; this marker is not yet a surveyed stopping board or platform mesh. Platform coordinates, lengths and exact stopping-board offsets need further field review before the driving model uses them.
8. Supply rail-top elevation anchors in metres of path distance, with one explicit vertical datum, covering the whole path. Heights interpolate linearly. On bridges, use rail-deck elevations rather than bare-earth terrain. Each anchor includes `distance_m`, `z_m`, `source`, `date` and `confidence`. The importer flags missing coverage, absent evidence and grades over 8%. Thresholds are inspection heuristics, not verified tram operating limits. A plausible profile also needs a dated track review of the bridge and approaches.
9. Record source URLs, retrieval dates, licenses, attribution and a completed redistribution review in `sources`. Optionally set expected SHA-256 values to reject changed inputs. All builds record the actual input and selection hashes. These are provenance records, not an automatic legal determination. Keep external data licenses separate from game code. OSM-derived data must retain ODbL attribution and applicable database-sharing obligations.
10. Build and resolve every blocker:

    ```powershell
    python -m route_tools build --config data/line2/outbound.json --gtfs data/private/vt.zip --osm data/private/corridor.osm --out build/line2-outbound --strict
    ```

Do not mark approximate geometry as verified to make a build pass. Record manual corrections in the selection file and retain their references. An OSM topology correction needs a reviewed source snapshot edit too; a non-existent edge is never silently invented. The current pipeline exports the selected corridor only; whole-line paths and runtime rendering come later.

The full regional archive can remain private while selected complete trips are pinned for reproducible builds:

```powershell
python -m route_tools subset-gtfs --gtfs vt.zip --trip-id 141010001468542054 --trip-id 141010001468545503 --out NEW-SELECTED-TRIPS.gtfs.zip
```

This retains agency/routes, complete selected stop times, stops and parent stations, service calendars/exceptions, selected shapes, feed metadata and relevant attributions/booking rules. It records the original and subset hashes and refuses to overwrite a pinned file. `tools/prepare_line2.py` creates initial draft selections from reviewed inputs and retains existing selections so manual corrections survive.

## Ground reference and rail elevations

The ground reader supports the city's north-up, pixel-is-area, single-band Float32 tiled GeoTIFFs, with predictor 1 and uncompressed/LZW/Deflate storage. It checks CRS, nodata and tile bounds, and validates source hashes and RH2000 metadata. Unsupported formats fail explicitly. A ground profile is sampled at track nodes using each containing raster pixel; no interpolated value is silently substituted for nodata.

The five source tiles are `6398_147`, `6398_148`, `6399_147`, `6399_148` and `6400_147`. They come from the city's 2022 DEM, in EPSG:3007 / RH2000, under CC0. Raw tiles and sidecars are retained locally under `data/private/elevation/`. Derived `outbound.ground.json` and `inbound.ground.json` profiles are bundled, including tile hashes, URLs, archive-entry names and retrieval metadata.

`tools/fetch_height.py` is a Windows acquisition helper using PowerShell/.NET's normal HTTPS trust store. It reads a remote ZIP's directory and only the selected TIFF members via byte ranges, requires a stable strong ETag and validates ZIP CRCs before retaining files. It does not disable certificate validation and is not part of the offline build. For example:

```powershell
python tools/fetch_height.py --url https://opengeodata.goteborg.se/downloads/hojdmodell/2022/hojdmodell_2022_639_14.zip --entry 639_14/6398_147.tif
```

The remaining `6398`/`6399` tiles use the same archive; `6400_147` is in `hojdmodell_2022_640_14.zip`. Reproduce the reference profile from the retained TIFFs using:

```powershell
python -m route_tools terrain-profile --survey build/line2-outbound/route.json --tiles data/private/elevation/6398_147.tif data/private/elevation/6398_148.tif data/private/elevation/6399_147.tif data/private/elevation/6399_148.tif data/private/elevation/6400_147.tif --out build/outbound-ground.json
```

Every sampled rail height remains `null`. The inspection shows the ground trace dashed and highlights ground samples beneath bridge/non-ground track. Ground models include water/ground below bridges and do not establish rail-deck elevations. A separate sourced rail profile is still required. The reference profile's map hash, node sequence, distances, coordinate origin and file hash are checked when attaching it to a build.

## Independent city transport references

The city's CC0 **Baskarta SHP v2** transport layer contains 3D `Spårbunden trafik`, `Perrong` and `Brofäste` linework in EPSG:3007 / RH2000. A bounded corridor extract is bundled in `data/line2/city-transport-20261216.json.gz`, with original source hashes and acquisition metadata. Its coordinates use the outbound route's local EPSG:3006 origin; comparisons with the inbound route shift origins within that same shared grid.

The acquisition helper also supports the public Baskarta archive. It can fetch the `kommunikation.shp`, `.dbf` and `.prj` entries into `data/private/baskarta/` using bounded byte-range transfers and CRC verification. The offline PolyLineZ/UTF-8 DBF reader preserves record alignment and source Z coordinates, checks source hashes/projection/datum and filters the selected corridor. Import and compare:

```powershell
python -m route_tools city-transport --shp data/private/baskarta/kommunikation.shp --route build/line2-outbound/route.json --out build/city-transport.json
python -m route_tools review-route --route build/line2-outbound/route.json --city data/line2/city-transport-20261216.json.gz --osm data/line2/snapshots/corridor-20261216-v2.osm.gz --out build/outbound-review-candidate.json
```

The comparison samples city rail lines at 10 m path intervals, records matching feature IDs, lateral offsets and height disagreements, and compares platform sides from city linework and OSM geometry. A nearest rail match above 3 m remains flagged even though the search retains candidates up to 5 m. This prevents a threshold change from hiding the known 3.18 m inbound discrepancy near Frihamnen. Matching rail heights are a source reference, not a new survey; interpolations remain documented approximations.

The checked platform-side associations are stored in the editable selections with a scope note: door sides are verified from the two map sources, but the GTFS-based stopping-board positions remain approximate. The builder checks their evidence hashes. The adopted city rail profile is interpolated at the union of original vertices, city reference anchors and 10 m chainages. Original vertices remain in `source_path`; ground-reference associations still refer to those original node IDs.

## Scenery chunks

Both route builds and surveys export `scenery/index.json` and 256 m chunk files. These use the exact same metric coordinates and local origin as the track path. The default import bounds are the path's bounding rectangle plus 200 m; surveys without a path use the track graph bounds. The index records projection, source hash, license, feature count, per-chunk bounds and SHA-256 values. A future renderer can request chunks along the track rather than loading the full map.

Features are streets, building footprints, water areas/lines, platforms and green areas. Polygon rings are stitched by OSM node IDs, retaining inner holes and multiple outer rings (`PolygonRings`), using an even/odd fill. Missing ways, open area boundaries and ambiguous joins become warnings. No coordinates are joined by proximity. Every intersecting chunk references a feature even if the feature has no vertex inside that chunk. Geometry is retained whole, so consumers should deduplicate loaded features by source `id` and clip/cull to the scene as needed. Unused old chunk files can remain after rebuilding into the same directory; only files listed in the latest index are part of that build.

`height_m` is populated only from a supported numeric OSM height in metres; absent or unsupported values remain `null`. Storey counts do not silently become heights. `elevation_m` remains `null` until terrain and bridge datasets are integrated. These are source footprints, not finished scenery meshes. The route pack contains the chunk index; the standalone inspection page embeds a separate copy of the map context for offline viewing.

## Route-pack coordinates and semantics

`schema_version: 1` uses **SWEREF 99 TM (EPSG:3006)**, subtracting a local metric rendering origin at the first corridor GTFS stop. Metadata records both the geographic and absolute projected origin. Positions are metres, x grid-east/y grid-north/z up. Public projection functions normalize absolute grid coordinates to **easting, northing**, while EPSG's formal axis order is northing, easting. EPSG:3007 (SWEREF 99 12 00) conversion supports the city's terrain and base-map inputs.

The Krüger projection implementation matches all 15 [Lantmäteriet control points](https://www.lantmateriet.se/contentassets/a7ddfc3b7821498da8b55cd3f71b5150/kontrollpunkter_sweref99tm.pdf) to within 1 mm. That is numerical projection validation, not a physical positional-accuracy claim. WGS84 coordinates are treated as SWEREF99 geographic for mapping without an epoch/datum correction; source survey/OSM/GTFS uncertainty still applies. [Projection parameters](https://www.lantmateriet.se/sv/geodata/gps-geodesi-och-swepos/referenssystem/tvadimensionella-system/sweref-99-projektioner/) and [formulas](https://www.lantmateriet.se/globalassets/geodata/gps-och-geodetisk-matning/gauss_conformal_projection.pdf) are documented by Lantmäteriet.

Heights use a separately recorded vertical datum; absent heights are JSON `null`. `path[].distance_m` is cumulative directed track distance, shared by the inspection map and future simulation. A broken connection remains a draft error, with `connected_from_previous: false`. Never drive a draft pack. The full graph is retained to review neighbouring tracks. A GTFS shape is a visual guide only; it is not substituted for rail geometry.

`stops` retains GTFS stop IDs, parent station, platform code, arrival/departure seconds, projected track markers, platform offsets, door side and review evidence. `sources` pins the inputs. `ready_for_scene` is false for synthetic data or any error. It represents the recorded review gates; independent physical verification remains the responsibility of the route author. Warnings such as a missing GTFS shape are visible but can be resolved using other references.

## Source research and remaining work

Checked 2026-12-16:

- [Västtrafik Line 2](https://www.vasttrafik.se/reseplanering/tidtabeller/linje/9011014500200000/) lists a timetable valid 2026-12-13 through 2027-06-13. Its combined platform list is not a trip definition.
- [Published Line 2 timetable](https://tidtabeller.vasttrafik.se/5002__0__LINE__20261213__20270613__08f61839-eaee-4ac1-ac77-41f2fdbf0779__1,0__2830475.html) timing points were checked against the selected full weekday trips; see `timetable-review.json`.
- [GTFS Regional](https://www.trafiklab.se/api/gtfs-datasets/gtfs-regional/) documents static downloads. [Trafiklab's FAQ](https://www.trafiklab.se/docs/using-trafiklab-data/frequently-asked-questions/) states the GTFS dataset is CC0 and redistribution is allowed. A small subset of the supplied `vt.zip` is bundled with original-source and subset hashes.
- [OSM copyright and licensing](https://www.openstreetmap.org/copyright) documents ODbL attribution and reuse terms. Two bounded extracts and three completed polygon relations form snapshot v2, with acquisition metadata retained next to it.
- [City elevation product description](https://opengeodata.goteborg.se/files/hojdmodell/2022/hojdmodell_2022_en.pdf) specifies CC0, EPSG:3007, RH2000, Float32 and 0.5 m ground pixels. Ground data are now sampled along both paths; this does not supply bridge rail-deck heights.

Both corridor selections have recorded map/platform and rail-profile reviews. The known inbound city/OSM mismatch remains explicitly flagged, and detailed physical accuracy is not claimed. Full-length routes and finished scenery remain future work. See [development status](PROGRESS.md) and [building source research](BUILDING_SOURCES.md).
