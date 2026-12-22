# Line 2 map data notice

© OpenStreetMap contributors. The bundled snapshot, path proposals and their derived map databases are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [OSM copyright and attribution](https://www.openstreetmap.org/copyright). This notice applies to map data, not to an independently chosen license for the game code.

`snapshots/corridor-20261216-v2.osm.gz` is a normalized merge of two public OSM API map extracts plus three complete river/landcover relations, acquired on 2026-12-16. Its `.source.json` records original request URLs, bounding boxes, retrieval times, SHA-256 hashes and object counts. Geometry, OSM object IDs, versions, tags and relation membership are retained; contributor account metadata is omitted. Gzip uses a fixed timestamp for repeatable output. The original source archives are retained locally under ignored `data/private/`. The superseded first snapshot is retained for provenance; current selections use v2.

The snapshot itself is the editable source database for the map products made from it. Keep this notice and attribution with copies and derived data, and make the ODbL source database available as applicable when distributing map products. The inspection page displays attribution and a link to OSM licensing; scenery indexes retain attribution, source hashes and license links.

`outbound.proposal.json` and `inbound.proposal.json` come from ordered OSM route relations `53646` and `2413519`, with source hashes and endpoint padding. The direction-specific selections associate these paths with the chosen GTFS trips. Door sides have been checked against city and OSM platform geometry; stopping-board positions remain approximate. City rail-height references are adopted as interpolated mapped geometry, with original source vertices preserved separately from the resampled driving path.

`snapshots/selected-trips-20261216.gtfs.zip` contains two complete selected trips and their dependencies from the user's Västtrafik regional static feed, version 2026-12-16. GTFS data are **CC0-1.0**, as documented in [Trafiklab's FAQ](https://www.trafiklab.se/docs/using-trafiklab-data/frequently-asked-questions/). Attribution: Samtrafiken / Västtrafik. The sidecar records the original feed hash and the subset hash. No API key or authenticated URL is included. `timetable-review.json` records selected public timing-point facts; the full timetable page is retained locally and is not redistributed.

`outbound.ground.json` and `inbound.ground.json` contain ground reference samples from **Göteborgs Stad Höjdmodell 2022**, in SWEREF 99 12 00 / RH2000, under **CC0-1.0**. [Product description and license](https://opengeodata.goteborg.se/files/hojdmodell/2022/hojdmodell_2022_en.pdf). Each profile records source-tile hashes, archive URLs and entry names, ETags, CRCs and acquisition dates. Raw TIFFs remain local. The numerical ground samples are derived from the city's CC0 raster; their associations with OSM track nodes/path distances remain part of the OSM-derived map database.

`city-transport-20261216.json.gz` contains a bounded extract of **Göteborgs Stad Baskarta SHP v2**, with source rail/platform/bridge-abutment 3D lines, source record IDs and original source-file hashes. City data are **CC0-1.0**; [product description](https://catalog.goteborg.se/store/6/resource/6501). Its source coordinates are EPSG:3007 / RH2000, converted to the outbound EPSG:3006 rendering origin. `outbound.route-review.json` and `inbound.route-review.json` record comparisons with the OSM paths and platform geometry. These files retain source IDs, numerical offsets, height spread and the known inbound mismatch; the city geometry's original CC0 terms remain recorded separately from OSM-derived associations.

Signal rules, speed limits and some detailed track geometry remain approximations. Ground below bridges is not a rail-deck profile. The inbound city/OSM rail comparison includes one 3.18 m lateral mismatch near Frihamnen, retained explicitly in the review. This data supports an early game prototype; it is not an authoritative operating or engineering model.

In the hosted prototype the editable map database and its associated selections/reviews are provided under [sources/](sources/snapshots/corridor-20261216-v2.osm.gz). JSON files retain their original source IDs and licence metadata. The renderer uses original placeholder geometry and estimated heights where no source building height exists; these estimates do not alter the source database. Three.js is distributed under the MIT licence; its notice is included with the game.

The central terrain source `central-ground.json` is a CC0 extract of Göteborgs Stad Höjdmodell 2022. Reproduce it with `python tools/central_ground.py` using the five TIFFs named and hashed in `outbound.ground.json` under `data/private/elevation`. Rows run south to north in the EPSG:3006 grid, columns west to east at 8 m intervals. Values are median RH2000 centimetres sampled at the centre and four offsets of ±2 m in the source grid. Missing coverage remains null. Treat these as ground estimates only, especially near abutments and cuttings.

## Full-length selections, 2026-12-17

The ODbL snapshot `snapshots/line2-20261217.osm.gz` combines the central extract with both complete route relations and bounded northern terminal and Vågmästareplatsen extracts. See its sidecar for requests, hashes and dates. The CC0 city transport extract `network-transport-20261217.json.gz` uses the same Baskarta source as the short route.

Both full selections follow the 27 scheduled stops in order. Door side was checked against the route member platform polygon carrying the GTFS platform code, including where a stop node has a conflicting ref at Vågmästareplatsen or Friskväderstorget. Eight nearest city platform comparisons disagreed or were beyond 15 m. The affected records give the selected OSM way and retain the city comparison in the compressed review. All five sparse edges have matching city rail samples within 0.8 m.

The raw review files preserve 13 missing outbound and 11 missing inbound height samples. Interpolation also omits a crossing-line spike at outbound 7760 m and inbound 5770 m, and the ambiguous inbound sample at 4510 m. Adjacent samples span at most 50 m after omission. The profile is an approximation. Scenery coverage is partial outside the centre. Incomplete polygons are omitted and logged in inspection output.

## Station district

Glasiären uses OSM way 215300276 and five storeys of procedural glass. The [AF Gruppen project photograph](https://www.afgruppen.se/prosjekter/bygg/glasiaren/) informs the horizontal window bands and silver grid. Floor height, reflections and interior lights are approximate. No photo pixels or advertising are included.

Sveahuset uses outer way 73849934 of OSM relation 9552812. The six bays and paired windows follow the [Västra Hamngatan photograph](https://commons.wikimedia.org/wiki/File:Sveahuset_i_G%C3%B6teborg_01.jpg) and [corner view](https://commons.wikimedia.org/wiki/File:Sveahuset_i_G%C3%B6teborg_02.jpg). The sculpture, side wings and heights are approximate. No photograph is embedded.

The original Blender station exteriors use simplified measurements from OSM way 13704175 and relations 13739531 and 23096726. Centralhuset remains separate. Reference photographs are listed for comparison. No photo pixels are used. The models follow the photographed hipped roofs and awnings, two-line terminal sign and sloping glazing, and the low illuminated arch with CENTRALSTATION lettering. Window counts, sign locations, tower and arch proportions, roof slopes and colours are estimates. The Grand Central footprint is approximate in the snapshot.

- [Centralstationen from Drottningtorget](https://commons.wikimedia.org/wiki/File%3AG%C3%B6teborgs_Centralstation_seen_from_Drottningtorget.jpg) and [station exterior photo series](https://blog.livedoor.jp/elle_riki_travel/archives/3957234.html).
- [Nils Ericson Terminalen entrance](https://commons.wikimedia.org/wiki/File%3AG%C3%B6teborg_-_Bussterminalen_-_Nils_Ericson_Terminalen_%2811161964343%29.jpg) and [Sveriges Arkitekter, Kasper Salin Prize](https://www.arkitekt.se/arkitekturpris/kasper-salin-priset/nils-ericson-terminalen-vann-kasper-salin-priset/).
- [Grand Central exterior by Bert Leandersson, December 2026](https://entreprenaden.se/goteborg-grand-central-klart-med-524-000-aterbrukade-tegelstenar/) and [Peab project facts](https://peab.se/projekt/goteborg-grand-central/fakta-om-goteborg-grand-central/).

## Hôtel Eggers

The original Blender exterior follows the simplified perimeter of OSM way 73850869 in relation 1229863. [The hotel's history](https://hoteleggers.se/om-oss/var-historia) and [Ann-Sophie Qvarnström's 2023 façade photograph](https://commons.wikimedia.org/wiki/File%3AFa%C3%A7ade_of_Hotel_Eggers_in_Gothenburg_1.jpg) informed the pale plaster, balconies, red awnings, green roof and restaurant glazing. The window counts, heights, signs, street entrance and less visible elevations are approximations. The interior courtyard is omitted. No photo pixels are embedded.

## Platinan

The original Blender model uses OSM relation 10090801 and the outlines and heights of parts 1589920142–1589920148. [Vasakronan](https://vasakronan.se/projekt/platinan/) and the [Platinan building guide](https://lillabommen.se/app/uploads/2024/06/welcome_to_platinan.pdf#page=2) informed the blue-grey glass, offset bays and terraces. The +4 m base, glazing pattern, terrace planting and service enclosure are approximations. The shader uses the simulated sky. No reference photo pixels are included.

## Hisingsbron road approaches

The open section of Mårten Krakowgatan uses OSM ways 539515642, 539515645, 754283078 and 1355329860. The side ramps and Södra Sjöfarten overpass approximate ways 28599540, 125074853, 183291581 and 28938148. The model uses the central city height samples for reference. Tunnel mouths, barriers and lane paint are illustrative. Elsewhere the renderer estimates street widths from OSM widths, lane counts and road classifications.

The Hisingsbron carriageways in `tools/model_roads.py` approximate OSM ways 480082422, 732070273, 480082411, 1389860026, 480082424, 707347005, 655070758, 1158436804, 1215786776 and 480082418. Heights were estimated from transverse sections of the CC0 Baskarta SHP v2 kommunikation street edges and railings listed above, using the same projected deck axis as the Blender model. The ramps meet the shared deck at −125 m and +380 m. Lane widths, structural supports, slip lanes and path boundaries are simplified.

## Domkyrkan

[Göteborgs domkyrka september 2011](https://commons.wikimedia.org/wiki/File:G%C3%B6teborgs_domkyrka_september_2011.jpg), ArildV, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The 960 px Wikimedia Commons thumbnail supplies the entrance, brickwork and clock faces. Cropped, repeated and scaled texture regions are shared under the same licence. The side and choir windows are modelled separately. Architectural geometry is approximate, based on OSM ways 24059735 and 232120021–28.

[Cathedral of Gothenburg, east side](https://commons.wikimedia.org/wiki/File:Cathedral_of_Gothenburg_%28east_side%29.JPG), D.O.G.A., 7 February 2008, public domain. Visual reference for the raised apse parapet, drainage and copper-domed sacristy. The northeast footprint follows the mapped outline. Heights, glazing and trim are estimates. The photograph is not bundled.

## Nordstan glass entrance

[Entrance to Nordstan from Brunnsparken in Gothenburg](https://commons.wikimedia.org/wiki/File:Entrance_to_Nordstan_from_Brunnsparken_in_Gothenburg.jpg), Ann-Sophie Qvarnström (W.carter), 27 February 2023, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The 960 px Wikimedia Commons thumbnail is used with a cropped and perspective-adjusted UV mapping above the doors. The adapted façade texture is also licensed under CC BY-SA 4.0.

## Swedish stop announcements

The local pronunciation dictionary in `tools/swedish-phonemes.json` supplies Piper symbols directly. The `next` entry says “Nästa hållplats”. The game plays it before each upcoming stop, and announces the initial platform by name alone. To regenerate individual clips, pass their names to the script, for example `python tools/announcements.py Domkyrkan Brunnsparken`.

The stop-name recordings are synthetic speech made locally with [Piper 2023.11.14-2](https://github.com/rhasspy/piper/releases/tag/2023.11.14-2) and [sv_SE-nst-medium](https://huggingface.co/rhasspy/piper-voices/tree/main/sv/sv_SE/nst/medium), trained by KBLab at the National Library of Sweden on CC0 NST speech. No official transit recordings are used. To reproduce, extract the Windows archive under `build/voice/`, put the ONNX file and its JSON beside it in `build/`, and run `python tools/announcements.py` with FFmpeg on PATH after building the routes.

## Änggården homes

The low timber homes use mapped plots, estimated ridge heights and original geometry. The palette, red roofs, trim and chimneys reference photographs of [Carl Skottsbergs gata 12–16](https://commons.wikimedia.org/wiki/File:Carl_Skottsbergs_gata_12-16.jpg) and [Fyrdalersgatan](https://commons.wikimedia.org/wiki/File:Fyrdalersgatan,_Änggården.jpg). Individual homes are approximate. No photo pixels are used.

## Southern height samples

Mapped trees around the two stops come from the southern OSM snapshot. Tree heights, foliage and rail clearances are illustrative.

Margretebergsgatan and adjacent paths over the tracks and highway use estimated deck grades between the city height samples at their ends.

The three 4 m grids in `southern-ground.json` contain RH2000 centimetres from Göteborgs Stad Höjdmodell 2022 (CC0). Place the listed TIFF entries in data/private/elevation and run `python tools/southern_ground.py`. Each patch blends into the 16 m city grid near its rim. The game levels the Axel Dahlströms Torg terminal loop to an estimated 35.96 m and approximates the decks of OSM ways 72072780, 163663896, 163663881 and 163663884. The southwest span includes the adjacent footways. These are visual approximations.

## Southern and Hisingen street scenery

The full game routes supplement the surveyed track with buildings and streets from
`snapshots/south-20261220.osm.gz` and `snapshots/hisingen-20261220.osm.gz`
(© OpenStreetMap contributors, ODbL 1.0). Each sidecar identifies three original
map requests, timestamps and hashes. To reproduce the subsets, place the XML files and matching
`.osm.source.json` sidecars in `data/private` as axel-20261220.osm,
botaniska-20261220.osm, linne-20261220.osm, biskopsgarden-20261220.osm,
ramberg-20261220.osm and hjalmar-20261220.osm and run `python tools/pin_scenery.py`.
The offline game build selects features near the route and prefers existing
feature IDs in overlapping areas. Street grades, building heights without tags
and façade finishes are approximations. The renderer offsets the shelter at
Gropegårdsgatan A (way 1255591331) about 3.5 m toward the platform to avoid
the inbound rail. The supplement does not change routing.

The transept doors and cornices at Domkyrkan follow the [Gustavi domkyrka inventory](https://www.kyrkoguidergoteborgsstift.se/resources/RAPPORT-Go%CC%88teborgs-domkyrka.pdf#page=40), pages 39–41. Their dimensions and details are estimates.

The cathedral's side windows and rounded choir use original geometry inspired by [Axel Lindahl's southwest photograph](https://commons.wikimedia.org/wiki/File:G%C3%B6teborgs_domkyrka_-_KMB_-_16000200156897.jpg) and the [east elevation](https://commons.wikimedia.org/wiki/File:Cathedral_of_Gothenburg_(east_side).JPG). Bay spacing and glazing are approximate. Neither reference image is embedded.

The full corridor and Slottsskogen use Göteborgs Stad Höjdmodell 2022 (CC0). Run `python tools/southern_ground.py` after route preparation with the source TIFFs named in `southern-ground.json`. The corridor grid contains 128 m blocks of 9 × 9 RH2000 centimetre values at 16 m intervals. The three detailed southern patches retain 4 m spacing. The renderer interpolates between samples and lowers ground near rails for clearance.

## Park trees

`park-trees.json` contains OpenStreetMap tree nodes inside Kungsparken (relation 2108732) and Slottsskogen (15023830), © OpenStreetMap contributors, ODbL 1.0. Rebuild with `python tools/park_trees.py` using the pinned central extract and the two local Slottsskogen extracts listed by URL and hash. Heights and canopy sizes are illustrative.

## Vasagatan and Annedalskyrkan

The ODbL tree subset in `vasa-trees.json` contains OpenStreetMap node IDs, latitudes and longitudes. Crown sizes are illustrative. Annedalskyrkan uses the mapped footprint, city elevation samples and an original model with estimated proportions. References include the [heritage register](https://app.raa.se/open/bebyggelse/bebyggelseobjekt/17f1cbbd-8d79-4e3f-b9cb-5cdf7f3d6843) and [Göteborg & Co exterior photograph](https://www.goteborg.com/platser/annedalskyrkan/).

## Campus, square and stadium

The following photographs were used as visual references only. The game uses original geometry and colours. Dimensions and detailing beyond the mapped outlines are estimates.

- [VBK, Pedagogen](https://www.vbk.se/projekt/pedagogen/) and [University of Gothenburg, campus guide, page 5](https://www.gu.se/sites/default/files/2023-11/SVEBI%20-%20program%20%28final%29_0.pdf#page=5) informed the masonry, glazing and window patterns on OSM ways 52143531, 148158006 and 84872311.
- [Göteborg & Co, Gustaf Adolfs Torg](https://www.goteborg.com/platser/gustaf-adolfs-torg) and [Göteborg Konst, Gustav II Adolfs staty](https://goteborgkonst.se/artwork/gustaf-ii-adolf/) informed the paving, lamps and simplified model of Bengt Erland Fogelberg’s 1854 monument. The square follows OSM relation 12798352 and the statue is placed at node 482738317.
- [Göteborg & Co, Slottsskogsvallen](https://www.goteborg.com/platser/slottsskogsvallen) supplied the aerial reference for the oval and infield. The stand and pavilion positions use the southern snapshot, including ways 180735448, 180735450 and 624228127–129. The level track surface is estimated from the surrounding terrain.

## Scheduled traffic

The traffic snapshot uses Samtrafiken / Västtrafik GTFS Regional (CC0), service day 2026-12-16. The associated OSM route IDs, colours, ordered shared ways and stop associations are covered by the ODbL notice above. Run `python tools/traffic.py` with the original regional ZIP and both full route builds present to recreate the schedule. The overlay selects consecutive GTFS platforms on shared OSM ways. Times between platforms, boarding duration and vehicle assignments are approximations. Line 5 uses the connecting track between Lilla Bommen and Hisingsbron in both directions for same-direction traffic. Branch heights interpolate to an approximate street elevation. Other segments end at their last matching stop. Original procedural building textures and water effects are independent artwork.
