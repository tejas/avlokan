The studio's typefaces, served with the site from assets/fonts/ so that
opening a page contacts no one but avlokan.org. All are under the SIL Open
Font License 1.1 (https://openfontlicense.org), which permits redistribution
alongside the site.

Fetched from Google Fonts on 29 November 2026, as variable fonts, and only
the subsets the archive uses:

  inter-latin-ext.woff2                      Inter, latin-ext, weight 400 600
  inter-latin.woff2                          Inter, latin, weight 400 600
  newsreader-latin-ext.woff2                 Newsreader, latin-ext, weight 500 600
  newsreader-latin.woff2                     Newsreader, latin, weight 500 600
  noto-serif-devanagari-devanagari.woff2     Noto Serif Devanagari, devanagari, weight 400 600

Inter: The Inter Project Authors. Newsreader: Production Type.
Noto Serif Devanagari: Google LLC / The Noto Project Authors.

The @font-face rules that use them, with each file's unicode-range, are in
CSS in avlokan_site/build.py. A browser downloads a file only when the page
has characters in its range: Devanagari only on a page with Devanagari.
