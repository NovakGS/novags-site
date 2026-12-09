# Volumetrics deliverables

Unlisted client page for a stockpile / earthwork job. The page shell lives in this repo. Each job's map tiles, GeoJSON, reports, and `config.json` are uploaded to R2 and are not committed here.

Share link: `https://novakgs.com/d/<slug>`

Data base: `https://maps.novakgs.com/<slug>/`

The slug is 6 to 80 characters, lowercase letters, digits, and hyphens (`[a-z0-9-]{6,80}`). `demo-volumetrics` is reserved for the layout preview. Prefer an unguessable slug. The page is `noindex`, sends `Referrer-Policy: no-referrer`, is not in the sitemap, and is not linked from the public site.

## Layout preview (no R2)

- `https://novakgs.com/d/demo-volumetrics`
- or any `/d/<slug>?config=/deliverables/example-config.json`

`example-config.json` uses fake names, fake volumes (`111.1` and `222.2` cubic yards, one pile with no volume), and public basemap tiles labeled placeholder. The pile polygons sit on the National Mall so there is a map to look at. They are not a project site.

`?config=` accepts a same-origin path, any `https://` URL, or `http://localhost` / `http://127.0.0.1`. When it is set, the page shows a preview banner. The published job ignores the query string only when the query string is absent: a `?config=` link replaces the R2 config on purpose, for local review.

Locally, from the site root:

```bash
npx wrangler pages dev .
```

Then open `/d/demo-volumetrics`. A static server also works for `/deliverables/index.html?config=/deliverables/example-config.json`. The `/d/<slug>` route itself is a Pages Function (`functions/d/[slug].js`) because the root `functions/_middleware.js` means `_redirects` is not applied.

## What to upload for a job

Put files at `https://maps.novakgs.com/<slug>/`. The bucket already allows `novakgs.com`, `www.novakgs.com`, and `*.novags-site.pages.dev`. Paths inside `config.json` can be relative to that folder. The page requests `config.json` with `cache: 'no-store'`.

```text
config.json
tiles/flight2/{z}/{x}/{y}.png
tiles/flight1/{z}/{x}/{y}.png
tiles/hillshade/{z}/{x}/{y}.png
tiles/cutfill/{z}/{x}/{y}.png
piles.geojson
reports/volume-report.pdf
downloads/...
```

Tile sets are EPSG:3857 XYZ. Bounds are WGS84 `[[south, west], [north, east]]`.

Do not commit rasters, tiles, PDFs, real volumes, client names, or real slugs. This repository is public.

## Config fields

The JSON Schema is `config.schema.json`. A job file looks like this, with real addresses only on R2:

```json
{
  "title": "Stockpile volumes",
  "client": "Client name",
  "job": "JOB-ID",
  "date": "2026-06-15",
  "site": {
    "bounds": [[0.00, 0.00], [0.01, 0.01]],
    "minZoom": 14,
    "maxZoom": 22,
    "attribution": "Novak Geospatial Solutions"
  },
  "quickViews": [
    { "name": "North pad", "bounds": [[0.005, 0.002], [0.009, 0.007]] }
  ],
  "layers": [
    {
      "id": "flight2",
      "role": "flight2",
      "title": "Flight 2 ortho",
      "type": "xyz",
      "url": "tiles/flight2/{z}/{x}/{y}.png",
      "minZoom": 14,
      "maxZoom": 22,
      "status": "ready"
    },
    {
      "id": "flight1",
      "role": "flight1",
      "title": "Flight 1 ortho",
      "type": "xyz",
      "url": "tiles/flight1/{z}/{x}/{y}.png",
      "status": "ready"
    },
    {
      "id": "hillshade",
      "role": "hillshade",
      "title": "DEM hillshade",
      "type": "xyz",
      "url": "tiles/hillshade/{z}/{x}/{y}.png",
      "opacity": 0.75,
      "status": "pending"
    },
    {
      "id": "cutfill",
      "role": "cutfill",
      "title": "Cut / fill (flight 2 − flight 1)",
      "type": "xyz",
      "url": "tiles/cutfill/{z}/{x}/{y}.png",
      "opacity": 0.8,
      "status": "ready",
      "legend": [
        { "label": "Cut", "color": "#d4543c" },
        { "label": "Fill", "color": "#3d7ea6" }
      ]
    },
    {
      "id": "piles",
      "role": "piles",
      "title": "Pile outlines",
      "type": "geojson",
      "url": "piles.geojson",
      "nameProperty": "name",
      "volumeProperty": "volume_cu_yd"
    }
  ],
  "reports": [
    { "title": "Volume report", "url": "reports/volume-report.pdf", "size": "1.8 MB", "date": "2026-06-15" }
  ],
  "downloads": [
    { "group": "Orthomosaic", "title": "Flight 2 orthomosaic", "format": "GeoTIFF", "size": "640 MB", "url": "downloads/flight2-ortho.tif" },
    { "group": "Elevation", "title": "DSM", "format": "GeoTIFF", "status": "not_produced" }
  ]
}
```

| Field | Use |
| --- | --- |
| `layers[].role` | `flight2` base map. `flight1` swipe / overlay. `hillshade`, `cutfill`, `piles`, or any other overlay name. |
| `layers[].status` | `ready`, `pending` (checkbox disabled, label **In progress**), or `not_produced`. A pending layer is not requested. |
| `layers[].url` | `https://` or a path relative to `config.json`. XYZ templates keep `{z}`, `{x}`, `{y}`. |
| `quickViews` | Buttons that fit the map to `bounds`. **Fit to site** uses `site.bounds`. |
| Pile popup | Name from `nameProperty` (default `name`). Volume from `volumeProperty` (default `volume_cu_yd`), shown in cubic yards. If that value is missing, blank, or not a number, the popup says **Final volume pending**. Other properties are listed; `propertyLabels` renames them; `hideProperties` drops them. |
| `cutfill.legend` | Color chips while the layer is on. For GeoJSON, set `classProperty` (default `class`) and `legend[].value` to the property value. For a raster, omit `value` and the chips are a key only. |
| `reports` | Cards in Deliverables. `title`, `url`, `size`, `date`. |
| `downloads` | Grouped by `group`. `not_produced` renders greyed **Not yet produced** with no link. |
| `defaultOn` | Overlay visible at load. Piles start on unless `defaultOn` is false. |

`status: "pending"` on a report or download says **In progress**.

## Accuracy

The footer is the only accuracy statement: the page is for visualization and communication, and positional accuracy is only as stated in the ASPRS accuracy report. Do not put RMSE, class, or other accuracy figures in `config.json` strings that this page will display.

## Privacy headers

`/d/*` and `/deliverables/*` in `_headers`, and the Pages Function, send:

- `X-Robots-Tag: noindex, nofollow, noarchive`
- `Referrer-Policy: no-referrer`

The HTML template also has `<meta name="robots" content="noindex, nofollow, noarchive">`.
