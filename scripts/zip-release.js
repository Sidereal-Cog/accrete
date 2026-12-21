#!/usr/bin/env node

import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pipeline } from 'stream/promises';
import archiver from 'archiver';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { name, version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const browsers = ['chrome', 'firefox'];

async function createZip(browser) {
  const distPath = resolve(root, 'dist', browser);
  if (!existsSync(resolve(distPath, 'manifest.json'))) {
    throw new Error(`dist/${browser}/manifest.json is missing, run the build first`);
  }

  const zipName = `${name}-${browser}-${version}.zip`;
  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('warning', (warning) => archive.destroy(warning));
  archive.directory(distPath, false);

  // pipeline resolves once the file is fully written
  const written = pipeline(archive, createWriteStream(resolve(root, 'releases', zipName)));
  await Promise.all([archive.finalize(), written]);

  console.log(`Created: releases/${zipName} (${(archive.pointer() / 1024 / 1024).toFixed(2)} MB)`);
}

try {
  mkdirSync(resolve(root, 'releases'), { recursive: true });
  for (const browser of browsers) await createZip(browser);
} catch (error) {
  console.error('Error creating release packages:', error.message);
  process.exit(1);
}
