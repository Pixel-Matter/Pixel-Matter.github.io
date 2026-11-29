# The code's fonts

Krendel's settings offer these fonts for the code. `web/fonts.css` gives each its family, and a browser loads one only when the code takes it. Each folder has the font's license.

| Folder             | Family           | Source                                                                                                                 | License                                          |
| ------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `8bit`             | ZX Spectrum, ZX Spectrum 6x8, Cambridge Z88, MSX | The WOFF2 files of [Polyglot 8-bit](https://github.com/Pixel-Matter/polyglot-8bit-fonts) at `de081b6`: the machines' own typefaces with extended Latin and Cyrillic | GPL-3.0-or-later, `COPYING.txt` |
| `8bit`             | PICO-8           | The same, after Lexaloffle Games' font | CC0-1.0, `LICENSE-pico-8.txt` |
| `8bit`             | TIC-80           | The same, after [TIC-80](https://github.com/nesbox/TIC-80)'s font, Copyright (c) 2017 Vadim Grigoruk | MIT, `LICENSE-tic-80.txt` |
| `ibm-pc-8x8`       | IBM PC 8x8       | The IBM PC CGA's 8×8 font with an extended set: WebPlus IBM CGA of [The Ultimate Oldschool PC Font Pack](https://int10h.org/oldschool-pc-fonts/fontlist/font?ibm_cga) 2.2, by VileR, with the glyphs of the sheet beside it, which adds Kazakh's, Tatar's and Uzbek's letters. IBM PC 8x8 Tall is the same font half as wide | CC BY-SA 4.0, `LICENSE.TXT`                      |
| `iosevka`          | Iosevka          | Iosevka Fixed 34.9.1, Copyright (c) 2015-2026 Renzhi Li                                                                | OFL-1.1, `LICENSE.md`                            |
| `jetbrains-mono`   | JetBrains Mono   | Copyright 2020 The JetBrains Mono Project Authors                                                                      | OFL-1.1, `OFL.txt`                               |
| `fira-code`        | Fira Code        | Copyright 2014-2021 The Fira Code Project Authors                                                                      | OFL-1.1, `LICENSE.txt`                           |
| `hack`             | Hack             | Copyright 2018 Source Foundry Authors, and 2003 Bitstream, Inc.                                                        | MIT and the Bitstream Vera License, `LICENSE.md` |
| `ibm-3270`         | IBM 3270         | Copyright 2011-2022 Ricardo Banffy and 1993-2011 Paul Mattes                                                           | OFL-1.1, `LICENSE.txt`                           |
| `bigblue-terminal` | BigBlue Terminal | Copyright 2015 VileR                                                                                                   | CC BY-SA 4.0, `LICENSE.txt`                      |
| `monocraft`        | Monocraft        | Copyright 2022 Idrees Hassan                                                                                           | OFL-1.1, `OFL.txt`                               |
| `press-start-2p`   | Press Start 2P   | Copyright 2012 The Press Start 2P Project Authors                                                                      | OFL-1.1, `OFL.txt`                               |

## The IBM PC font's sheet

`ibm-pc-8x8/ibm-pc-8x8.png` is the IBM PC font's sheet, in the layout of Polyglot 8-bit's sheets, which [its README](https://github.com/Pixel-Matter/polyglot-8bit-fonts#the-sheets) has, with cells 8 pixels wide: the font's own glyphs for the sheets' characters, and the letters it lacks, each made from them. `make-fonts.py` puts the sheet's glyphs into `WebPlus_IBM_CGA.woff`, whose other glyphs, Greek among them, stay as they are, and writes `ibm-pc-8x8.woff2`. It writes `ibm-pc-8x8-tall.woff2` too, the IBM PC 8x8 Tall font: the same with every glyph half as wide, so that its pixels are twice as high as wide.
