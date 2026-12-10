// Production build: bundle index.html with Tailwind, then copy the data
// that tools/export_site.py wrote to public/data.
import tailwind from "bun-plugin-tailwind";
import { cp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";

await rm("dist", { recursive: true, force: true });
const result = await Bun.build({
  entrypoints: ["./index.html"],
  outdir: "./dist",
  plugins: [tailwind],
  minify: true,
  sourcemap: "linked",
  publicPath: "./",
  define: { "process.env.NODE_ENV": '"production"' },
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
if (existsSync("public/data")) {
  await cp("public/data", "dist/data", { recursive: true });
} else {
  console.warn("public/data is missing: run `bun run data` first");
}

// Fonts ship as two Latin-subset files next to the page, not inlined in the
// stylesheet: German, French and Italian need nothing beyond Latin.
const fonts = [
  [
    "Archivo Variable",
    "100 900",
    "62% 125%",
    "@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2",
  ],
  [
    "Source Serif 4 Variable",
    "200 900",
    "",
    "@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2",
  ],
] as const;
let css = "";
let preload = "";
for (const [family, weight, stretch, file] of fonts) {
  const name = file.split("/").pop()!;
  await cp(`node_modules/${file}`, `dist/fonts/${name}`);
  css += `@font-face{font-family:"${family}";font-style:normal;font-display:swap;font-weight:${weight};${stretch ? `font-stretch:${stretch};` : ""}src:url(./fonts/${name}) format("woff2-variations")}\n`;
  preload += `<link rel="preload" href="./fonts/${name}" as="font" type="font/woff2" crossorigin />`;
}
await Bun.write("dist/fonts.css", css);
const html = await Bun.file("dist/index.html").text();
await Bun.write(
  "dist/index.html",
  html.replace("</head>", `${preload}<link rel="stylesheet" href="./fonts.css" /></head>`),
);
await Bun.write("dist/.nojekyll", "");
console.log(`Built ${result.outputs.length} files into dist/`);
