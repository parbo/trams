# Building geometry for the Line 2 corridor

Source research checked 2026-12-16. No finished building assets have been imported yet.

| Source | Available geometry | Practical use and limitations |
| --- | --- | --- |
| [Göteborg open Baskarta](https://opengeodata.goteborg.se/files/baskarta/baskarta_dwg.html), [product description](https://opengeodata.goteborg.se/files/baskarta/baskarta_dwg_v2_sv.pdf) | 3D linework, building/facade lines, roof contours and other street features; DWG and SHP offerings | CC0; use the relevant product's actual geometry and metadata to generate meshes. This is not a ready-made set of textured glTF buildings. The documented coordinate systems are EPSG:3007 and RH2000. |
| [City 3D-data products](https://goteborg.se/wps/portal/start/bygga-bo-och-leva-hallbart/lantmateri-kartor-och-matning/kartor-och-geodata/kartprodukter/3d-data) | Roof wireframes and LOD2/LOD3 roof geometry | The listed coverage is limited to parts of the centre, with capture dates 2007–2012. Paid ordering and project-specific reuse terms would need checking before using it. |
| [GlobalBuildingAtlas](https://github.com/zhu-xlab/GlobalBuildingAtlas) | Automatically derived footprints, heights and simple LoD1 volumes | Its current release separates ODbL footprints from CC BY-NC 4.0 height/LoD1 data. The noncommercial restriction makes the latter unsuitable as a default source for a potentially commercial game. Do not copy streaming-viewer data as an alternative to the released files. |
| Bundled OSM corridor snapshot | Footprints, some explicit heights, building tags | Already supported by the importer under ODbL. Heights that are absent remain unknown. This supports surrounding massing, with original modeling still needed for recognizable landmarks and facades. |

The current approach is to investigate the city's open geometry for building massing and street detail, then create original landmark meshes and materials where the driver sees them most clearly. Any source must be clipped, simplified, transformed into the route grid and exported as local scenery chunks. The importer already supports EPSG:3007 ↔ EPSG:3006 coordinates; mesh generation and building height interpretation remain future work.
