# Grid Maker

Open a PNG, JPEG or WebP image or drop it onto the editor. The sample island map lets you try the controls first. The browser processes files locally.

## Align the grid

Choose squares or hexagons. Cell size measures the distance between opposite sides. Drag the grid or focus the preview and use the arrow keys to move it by one source pixel. Hold Shift to move ten pixels.

The scale bar shows a measured length in the downloaded file. Turn it off to remove it from the preview and download. The eye button hides the grid for comparison in the preview only.

## Print a PDF

Choose a paper size, orientation and cell size in centimeters. Each sheet has 1 cm margins.

- **Fit to page** centers the image on one sheet. Changing the cell size changes the number of cells. The default is a 1 cm cell on landscape A4.
- **Tile across pages** locks the current grid to the image. Increase the cell size to spread the image over more sheets. Choose the paper size before switching to tiles if you want to start from a particular fit. To set an exact pixel spacing first, select PNG, adjust the grid and return to PDF with tiling enabled.

Dashed orange lines mark sheet boundaries in the preview. Print at 100% or actual size. Trim the margins and join sheets from left to right, then top to bottom. The scale bar appears on the first sheet.

The editor limits layouts to 100 sheets and approximately 40,000 cells.

PNG and JPEG use the original image dimensions and pixel units. PNG preserves transparency. JPEG and PDF use a white background.

## Development

Use Node 24 and npm.

```sh
npm ci
npm run dev
```

Run `npm test` for geometry and layout tests. Run `npm run build` to type-check the app and produce `dist/`. Use `npm run preview` to inspect the build.

## GitHub Pages

Connect this repository to GitHub. In Settings → Pages, select GitHub Actions as the source. Push to `main` to run tests and deploy the build. The Pages workflow also supports manual runs from the Actions tab.
