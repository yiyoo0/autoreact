import { readFile, writeFile } from "node:fs/promises";

const html = await readFile(new URL("./index.html", import.meta.url), "utf8");
const css = await readFile(new URL("./styles.css", import.meta.url), "utf8");
const js = await readFile(new URL("./app.js", import.meta.url), "utf8");

const bundled = html
  .replace('    <link rel="stylesheet" href="./styles.css" />', `    <style>\n${css}\n    </style>`)
  .replace('    <script src="./app.js"></script>', `    <script>\n${js}\n    </script>`);

await writeFile(new URL("./audio-visualizer-offline.html", import.meta.url), bundled);
