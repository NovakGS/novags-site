# novakgs.com

Merging to `main` publishes the site.

## Samples

Any change to a product also goes on its public samples, site-wide, in the same pull request. Gregg shouldn't have to ask. Products and their samples are listed in `tools/samples/samples.json`, and the steps are in `tools/samples/README.md`.

Before you push, run `node tools/samples/check.mjs`. If a change can't go on a sample, record the reason with `--left-off` and tell Gregg that day.

Public samples never show a client's name, place, parcel numbers, or pictures.
