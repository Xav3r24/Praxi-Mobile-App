#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
sharp.concurrency(2);

// Only rewrite known text-based source/config files; binary artwork remains untouched.
const root = process.cwd();
const assetRoot = path.join(root, 'www', 'assets');
const targets = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.png')) targets.push(full);
  }
}

walk(path.join(assetRoot, 'achievements'));
// The same supplied artwork is kept in the general asset directory and the
// dedicated Memory Match collection. Optimize both copies because each path
// is referenced independently by the app after PNG-to-WebP reference rewriting.
const specialAssets = [
  path.join(assetRoot, 'InShot_20261221_215139755.png'),
  path.join(assetRoot, 'games', 'memory-match', 'images', 'InShot_20261221_215139755.png')
];
for (const special of specialAssets) {
  if (fs.existsSync(special) && !targets.includes(special)) targets.push(special);
}

async function optimize(file) {
  const output = file.replace(/\.png$/i, '.webp');
  const metadata = await sharp(file).metadata();
  const isAchievement = file.includes(path.sep + 'achievements' + path.sep);
  const maxDimension = isAchievement ? 1200 : 1600;
  await sharp(file).rotate().resize({
    width: maxDimension, height: maxDimension, fit: 'inside', withoutEnlargement: true
  }).webp({
    quality: 91, alphaQuality: 100, effort: 6, smartSubsample: true
  }).toFile(output);
  const before = fs.statSync(file).size;
  const after = fs.statSync(output).size;
  fs.unlinkSync(file);
  return {
    file: path.relative(root, file).replace(/\\/g, '/'),
    dimensions: [metadata.width, metadata.height],
    before, after
  };
}

function rewriteReferences(dir) {
  const ignored = new Set(['node_modules', '.git', 'build', 'dist']);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignored.has(entry.name)) rewriteReferences(path.join(dir, entry.name));
      continue;
    }
    if (!entry.isFile() || !/\.(html|css|js|mjs|cjs|java|xml|json|gradle|properties|md|yml|yaml|txt)$/i.test(entry.name)) continue;
    const file = path.join(dir, entry.name);
    let content;
    try { content = fs.readFileSync(file, 'utf8'); } catch { continue; }
    if (content.includes('\u0000')) continue;
    const updated = content
      .replace(/(achievements\/[^\s"']+)\.png/gi, '$1.webp')
      .replace(/InShot_20261221_215139755\.png/g, 'InShot_20261221_215139755.webp');
    if (updated !== content) fs.writeFileSync(file, updated);
  }
}

(async () => {
  if (!targets.length) {
    console.log('No eligible Praxi artwork found; nothing to optimize.');
    return;
  }
  const results = new Array(targets.length);
  let nextIndex = 0;
  const workerCount = Math.min(2, targets.length);
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= targets.length) return;
      results[index] = await optimize(targets[index]);
    }
  }));
  const originalBytes = results.reduce((sum, result) => sum + result.before, 0);
  const optimizedBytes = results.reduce((sum, result) => sum + result.after, 0);
  rewriteReferences(root);
  console.log(JSON.stringify({
    optimizedFiles: results.length,
    originalBytes,
    optimizedBytes,
    savedBytes: originalBytes - optimizedBytes,
    savedPercent: Number(((1 - optimizedBytes / originalBytes) * 100).toFixed(1)),
    largest: results.sort((a, b) => b.before - a.before).slice(0, 12)
  }, null, 2));
})().catch(error => {
  console.error('Praxi artwork optimization failed:', error);
  process.exitCode = 1;
});
