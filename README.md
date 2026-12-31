# Grid Maker

Start with a black grid on a white background, or open a PNG, JPEG or WebP image. You can also drag a file onto the editor. The browser processes files locally.

On phones, tap **Options** to edit the grid and choose an export format. Tap **Done** or press Escape to return to the preview. You can import and export in either view.

Grid Maker uses the first supported language in your browser preferences and defaults to British English. Click the flag at the top to choose English, French, German, Italian or Spanish. The browser remembers your choice. Select **Use browser language** to switch back to automatic detection.

## Align the grid

Choose squares or hexagons. Cell size measures the distance between opposite sides. Drag the grid or focus the preview and use the arrow keys to move it by one source pixel. Hold Shift to move ten pixels.

Turn off **Grid** to preview and export the image without grid lines. Turn it back on to restore the grid and its position.

Open **Grid colour** and choose a mode.

- **Fixed** uses one colour for the whole grid. Choose white, black, green, blue or pink.
- **Dynamic** adapts the grid to the image. **Automatic** compares eight colours. **White · Greyscale** chooses between black and white. Green, blue, pink and custom colours keep the selected hue and compare six shades. A neutral custom colour uses greyscale.

Choose **Custom** in either mode to open the colour picker or enter a hex code. The editor remembers each mode's selection and custom colour separately.

**Luma weight** gives brightness differences more influence. Set it to 0 for RGB distance alone. On a red background, Automatic picks cyan at the default weight of 1 and white at 4. The slider goes up to 10. Reset restores 1.

Dynamic samples the image around each grid pixel with a Gaussian window. Wider strokes sample a larger area. The editor scores colours in sRGB and smooths transitions along the lines before applying opacity. For a fixed hue, the search uses 60% to 100% saturation and 20% to 80% lightness. See [maximum-contrast.md](maximum-contrast.md) for the formulas and examples.

If High Contrast fails, open **Error details** beside **Retry**. When reporting the issue, include those details and your browser version. You can also filter the browser console for `[Grid Maker]` to see which step failed.

## Print a PDF

Choose a paper size, orientation and cell size in centimeters. Each sheet has 1 cm margins.

- **Fit to page** centers the image on one sheet. Changing the cell size changes the number of cells. The default is a 1 cm cell on landscape A4.
- **Tile across pages** starts at 200% of the fitted image size. Adjust **Print scale** to change the size of the image while keeping the printed cell size. At 100% the image fits on one sheet. Changing the cell size while tiling scales the image with the grid.

Dashed orange lines mark sheet boundaries in the preview. Print at 100% or actual size. Trim the margins and join sheets from left to right, then top to bottom.

The editor limits layouts to 100 sheets and approximately 40,000 cells.

Dynamic PDF grids use the original image resolution so each line can change colour across the image. Fixed-colour PDF grids use vector lines.

PNG and JPEG use the original image dimensions and pixel units. PNG preserves transparency. JPEG and PDF use a white background.

## Development

Use Node 24 and npm.

```sh
npm ci
npm run dev
```

Run `npm test` to check grid geometry, print layouts, dynamic colour sampling and language selection. Run `npm run build` to type-check the app and produce `dist/`. Use `npm run preview` to inspect the build.

## GitHub Pages

Connect this repository to GitHub. In Settings → Pages, select GitHub Actions as the source. Push to `main` to run tests and deploy the build. The Pages workflow also supports manual runs from the Actions tab.
