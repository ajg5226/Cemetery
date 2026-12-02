# Self-hosted website fonts

Retrieved December 2, 2026 from the official Google Fonts CSS2 API and its
`fonts.gstatic.com` asset host. These are unmodified Latin WOFF2 subsets of the
same font versions previously loaded from Google Fonts: Cormorant Garamond v21
and Outfit v15. Their filenames contain the first 12 hexadecimal characters of
their SHA-256 digests for cache-safe versioning.

## Sources and verification

The [official CSS2 response](https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300..700;1,300..700&family=Outfit:wght@100..900&display=swap)
declares Cormorant Garamond normal and italic at weights 300–700 and Outfit
normal at weights 100–900. `fonts/fonts.css` preserves those ranges,
`font-display: swap`, and the source Latin `unicode-range`. This includes the
hero's italic 300 weight. Text outside the supplied subset uses the site's
existing system fallbacks.

| File in `birdsboro-website-production/fonts/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `cormorant-garamond-latin-normal.5d618c462b7a.woff2` | 37,776 | `5d618c462b7a5b74f442e1548880086af71764d9cc7d35c16ab45353da934621` |
| `cormorant-garamond-latin-italic.e6d6d1d73858.woff2` | 39,304 | `e6d6d1d73858aa9b66f3a3539f9dec22faab2276e61ad1d813bc04dd59c9c122` |
| `outfit-latin-normal.92684e4acde7.woff2` | 32,228 | `92684e4acde79ef07758cd09380b7e01e9824d8b061eddeda046f78c166d7b12` |

Official binary URLs:

- [Cormorant Garamond normal](https://fonts.gstatic.com/s/cormorantgaramond/v21/co3bmX5slCNuHLi8bLeY9MK7whWMhyjYqXtKky2F7g.woff2)
- [Cormorant Garamond italic](https://fonts.gstatic.com/s/cormorantgaramond/v21/co3ZmX5slCNuHLi8bLeY9MK7whWMhyjYrEtImSqn7B6D.woff2)
- [Outfit normal](https://fonts.gstatic.com/s/outfit/v15/QGYvz_MVcBeNP4NJtEtqUYLknw.woff2)

Each response returned HTTP 200 and `font/woff2`. The downloaded bytes have the
WOFF2 `wOF2` signature, match the file length in the WOFF2 header, and match the
SHA-256 values above. Their WOFF2 table directories contain both `fvar` and
`gvar`, confirming variable-font data. No local font conversion, subsetting, or metric overrides
were applied. The three binaries total 109,308 bytes; this is the asset total,
not a measured whole-page transfer size or performance score.

## Licenses

Both font families use the SIL Open Font License, Version 1.1. The complete,
unmodified copyright notices and license text are distributed beside the fonts:

- `fonts/Cormorant-Garamond-OFL.txt`: Copyright 2015 the Cormorant Project Authors.
  [Official license at Google Fonts commit 28bc5f04830e4c1355ed94d407e545c36f412a9e](https://raw.githubusercontent.com/google/fonts/28bc5f04830e4c1355ed94d407e545c36f412a9e/ofl/cormorantgaramond/OFL.txt).
- `fonts/Outfit-OFL.txt`: Copyright 2021 The Outfit Project Authors.
  [Official license at Google Fonts commit c6f965a0afa8fa6ceb9909884fc9a6c035b5a29f](https://raw.githubusercontent.com/google/fonts/c6f965a0afa8fa6ceb9909884fc9a6c035b5a29f/ofl/outfit/OFL.txt).

## Updating

Retrieve replacements from the official CSS2 API, preserve the appropriate
licenses and declared style/weight ranges, verify the WOFF2 responses, and
create new content-hashed filenames. Update `fonts.css` and any HTML preload
references together. Long-lived immutable caching is appropriate for the
hashed binaries; the stable `fonts.css` filename must remain revalidatable.
