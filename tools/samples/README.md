# Samples Check

Gregg, Dec 31 2026: "I need to trust that updates I make are also made to samples, site-wide."

**The rule:** a change to a product isn't finished until its public sample has it too, in the same pull request.

## What runs by itself

- **Samples Check**, on every pull request: fails when a product's files changed and its sample didn't, when a sample shares a file with the products but asks for an old version, when a client's name is in a sample, or when a new file isn't matched to a sample. It stops the merge only while "Samples Match Products" is a required check on `main` in the repo's settings.
- **Live Samples Check**, every morning: reads the newest real listing and the sample listing as visitors get them, and opens an issue for Gregg listing any feature the sample doesn't have. This is what catches a listing published from the PC, after it's live.

## When you change a product

1. Make the same change on its sample. `samples.json` lists each product, its files, and its sample.
2. Record it: `node tools/samples/check.mjs record portal "what changed on the sample"`
3. For the sample listing, which is published from the Land Intelligence program on Gregg's PC, publish it there first, look at the live page, then: `node tools/samples/check.mjs record listing --seen "what you saw"`
4. If it truly can't go on the sample: `node tools/samples/check.mjs record <product> --left-off "why"`. Gregg gets the reason in an issue. Tell him the same day too.

Don't edit `record.json` by hand, and don't take a product off the list to get past the check.

Sample pictures come only from the public samples, never from a client's page.

## What it can't see

- **Whether the sample's change is the right one.** It knows that both sides changed, not that they match. "Seen" is someone's word, which the morning check then tests.
- **Changes made on the PC,** until the morning check: the Land Intelligence program, the 3D model, the QGIS volumetrics page, inspections, and the 360 Panorama program. The morning check covers only the listing page.
- **Settings and styling on a live listing.** It compares which features are there, not how they look or how they open.
- **Words and faces inside pictures, videos, and PDFs.**
- **Portal features built in `functions/clients` and `functions/_lib/agents.js`.** Those files also run the admin page and sign-ins, so they aren't watched.
- **Pictures of a product on the sales pages,** which go out of date on their own.
