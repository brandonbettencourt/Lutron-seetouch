# Lutron 3D Wallplate Studio — seeTouch®, Sunnata® & Maestro®

An interactive, photorealistic Three.js configurator for **1–4 gang Lutron wallplates** featuring **seeTouch® keypads**, **RadioRA 3 Sunnata®**, and **RadioRA 2 / RA3 Maestro®** dimmers, switches, and fan controls.

## Features

- **1–4 Gang True-to-Scale Wallplates (NEMA `1.8125"` / `46.04 mm` Pitch)**
  - **Designer (Claro® `CW-1..4` / Satin Colors® `SC-1..4`)**: `4 11/16"` tall × `2 15/16"`, `4 3/4"`, `6 9/16"`, or `8 3/8"` wide screwless wallplate.
  - **Architectural (Nova T*® `NT-1..4`)**: `4 9/16"` tall square-corner beveled wallplate for seeTouch-only assemblies, including authentic matte-black polycarbonate rear adapter trim on metal finishes.
- **Mix & Match Devices Gang-by-Gang**
  - **RadioRA 3 Sunnata®**: PRO Dimmer (`RRST-PRO-N`), Electronic Switch (`RRST-8ANS`), and 4-Speed Fan Control (`RRST-ANF`) with contoured decorator rocker paddles, recessed FASS tab, and clickable frosted-white LED touch light bars.
  - **RadioRA 2 / RA3 Maestro®**: PRO Dimmer (`RRD-PRO`), Electronic Switch (`RRD-8ANS`), and 4-Speed Fan Control (`RRD-2ANF`) with flat tap switch, left vertical column of emerald-green status LEDs, and slender right dimming/fan-speed rocker.
  - **seeTouch® Keypads**: All 9 official 3–6 button layouts (`W3BS`, `W3BSRL`, `W3S`, `W4BS`, `W4S`, `W5B`, `W5BRL`, `W6B`, `W6BRL`) with upward-angled pillowed buttons, backlit green laser engraving, flush LEDs, and optional bottom Raise/Lower (`▼`/`▲`) split rockers.
- **Authentic Lutron Finish Compatibility Enforcement**
  - **Sunnata-only plates**: Unlock all **25 Designer finishes**, including all **20 New Satin Finishes** (`SW`, `BI`, `TP`, `MI`, `MN`, `SR` + 14 Sunnata-only New Satin shades) + 4 Gloss (`WH`, `IV`, `LA`, `BL`) + Stainless Steel (`SS`).
  - **Maestro-only plates**: **14 Designer finishes** (7 Gloss + 6 Satin + Stainless Steel `SS`).
  - **seeTouch-only plates**: **36 finishes** (7 Gloss + 6 Satin + 10 Architectural Matte + 13 Metal wallplates).
  - **Mixed multi-gang plates**: Automatically restrict available finishes to the authentic Lutron intersection shared across all installed device families (e.g., 11 shared Designer finishes when pairing Sunnata + seeTouch/Maestro).
- **Studio Lighting, Custom Wallpaper & Export**
  - Continuous Ambient Room Light (`Daylight` → `Evening` → `Dark Room`) & Backlight Intensity sliders with emerald & white LED light spill.
  - **Default Tintable Grasscloth Wallpaper**: Procedural woven sisal/hemp grasscloth tintable to any color via quick swatches or custom color picker, alongside Gallery Drywall, Limestone Plaster, White Oak Millwork, and Poured Concrete.
  - **Custom Repeating Wallpaper Uploader**: Drop or browse any wallpaper swatch with true-to-scale **Print Repeat Width** (`2" – 36"`) and **Standard Tile / Mirror Seamless** repeat modes.
  - Dynamic camera presets (`3/4`, `Front`, `Profile`, `Macro`), shareable multi-gang URL hash, and high-resolution PNG export.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```
