#!/usr/bin/env node
/**
 * Zero-dependency build script for interactive-flow-canvas.
 * Bundles src/index.html + src/canvas.css + src/canvas.js into the standalone
 * single-file template resources/flow-canvas-template.html, rebuilds the portable
 * single-file skill markdown, and validates JavaScript syntax & schema JSON.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const htmlShell = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8').replace(/\r\n/g, '\n');
const css = fs.readFileSync(path.join(ROOT, 'src/canvas.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\n$/, '');
const js = fs.readFileSync(path.join(ROOT, 'src/canvas.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\n$/, '');

// Validate JS syntax before bundling
new Function(js);

const cssTag = '  <link rel="stylesheet" href="./canvas.css" />';
const jsTag = '<script src="./canvas.js"></script>';
if (!htmlShell.includes(cssTag)) throw new Error('Missing CSS link placeholder in src/index.html');
if (!htmlShell.includes(jsTag)) throw new Error('Missing JS script placeholder in src/index.html');

const bundled = htmlShell
  .replace(cssTag, () => `  <style>\n${css}\n  </style>`)
  .replace(jsTag, () => `<script>\n${js}\n</script>`);

fs.mkdirSync(path.join(ROOT, 'resources'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'resources/flow-canvas-template.html'), bundled, 'utf8');

// Rebuild portable single-file Skill markdown
const skillMd = fs.readFileSync(path.join(ROOT, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const refMd = fs.readFileSync(path.join(ROOT, 'references/schema-and-examples.md'), 'utf8').replace(/\r\n/g, '\n');
const jm = refMd.match(/```json\n([\s\S]*?)\n```/);
if (!jm) throw new Error('Missing JSON example in references/schema-and-examples.md');
JSON.parse(jm[1]);

fs.mkdirSync(path.join(ROOT, 'portable'), { recursive: true });
fs.writeFileSync(
  path.join(ROOT, 'portable/interactive-flow-canvas-skill.md'),
  skillMd.trimEnd() + '\n\n---\n\n' + refMd,
  'utf8'
);

console.log('BUILD_OK', {
  bundleBytes: Buffer.byteLength(bundled, 'utf8'),
  jsBytes: Buffer.byteLength(js, 'utf8'),
  cssBytes: Buffer.byteLength(css, 'utf8')
});
