# Gothenburg tram model candidates

Checked 2026-12-16. The user asked to investigate freely available models before making the tram from scratch. No third-party model is bundled yet.

| Candidate | Evidence | Next assessment |
| --- | --- | --- |
| [GS M31 — 3D Warehouse](https://3dwarehouse.sketchup.com/model/a648a5fb-27a6-4d41-ad1f-959d1d96d28b) | Listing identifies a Gothenburg M31, approximately 15,594 polygons, 2.3 MB, 45 materials, metre units, modified 2022-11-04 | Strongest match for the plan's first tram. Confirm the current download/reuse terms, obtain the source through its normal download flow, inspect author attribution, cab/interior coverage, separate body sections, bogies, doors, UVs and textures. Convert and optimize for glTF if suitable. The listing credits Lardman. The normal download flow required sign-in. No file was obtained. |
| [Ticket to Ride Göteborg game pieces — Printables](https://www.printables.com/model/445786-ticket-to-ride-goteborg-game-pieces) | Set includes simplified M1/M29/M31/M32/M33-inspired STL miniatures; [indexed description](https://polyzon.org/en/model/printables/pr-445786) lists CC-BY-NC-SA | Useful shape references or a small-scale prototype candidate, but not a finished cab model. Confirm terms on the original download before use; the indexed noncommercial license limits release options. |
| [Gothenburg M33 — 3DModels.org](https://3dmodels.org/3d-models/gothenburg-m33-tram/) | Paid exterior model with many export formats | Not a free candidate; no purchase is planned. |

The existence of a model listing does not establish that it has a usable driver cab or independently articulated sections. Vehicle choice also needs to remain explicit: the selected GTFS trips do not identify their assigned physical tram. Reuse should speed up art production without making the first playable run depend on a detailed asset. Keep any imported asset's source, author, license, modifications and required credit alongside it.


## Original vehicle

The Blender source in `tools/model_tram.py` creates the game vehicle from simple solids. No third-party model, drawing or livery texture is embedded. The [operator fleet overview](https://goteborgssparvagar.se/om-oss/sparvagnar/) describes the M31 conversion. [Chalmers, figure 1](https://publications.lib.chalmers.se/records/fulltext/64465/64465.pdf#page=9) gives 11 / 8.66 / 11 m section lengths. [Svenska Spårvägssällskapet](https://www.sparvagssallskapet.se/vagnhallen/typ.php?typ_id=148) lists the 30.66 m length and 2.65 m width. The [Västtrafik design manual](https://partnerportalen.vasttrafik.se/globalassets/media/dokument/partnerportalen/fordonsdesign/designmanualer/sparvagn/designmanual-sparvagn-m31-2025-ver-3.4.pdf#page=24) identifies five entrances. References checked 2026-12-16.

Body contours, wheel offsets, door travel, glazing, paint and roof equipment are artistic approximations. The model uses sliding panels for all five entrances. The assignments of the actual scheduled trips remain unknown. The game places the wheel assemblies at four independent track distances and orients each body along the chord between its ends.
