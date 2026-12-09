# 3D client page viewer

Shared viewer for 3D model client pages at `/clients/<job>/`. The job folder in R2 holds:

- `index.html` (a short shell that loads `/viewer3d/v1/viewer.js`)
- `manifest.json` (site, job, client, location, captured, published, tileset, video, downloads)
- `model/` (the DJI Terra `terra_b3dms` 3D Tiles folder, `tileset.json` at its top)
- `downloads/` (OBJ zip, LAS, reports, fly-thru video)

Source is in `tools/viewer3d/src`; `tools/viewer3d/build.sh` bundles three.js and 3d-tiles-renderer into `viewer.js`.
Upload is done by `Make 3D Client Page.ps1` on the office PC.
