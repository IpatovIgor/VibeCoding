#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const readline = require('node:readline');

function usage(exitCode) {
  const script = 'sum-csv-column.js';
  const msg = [
    'Usage:',
    `  node ${script} <path-to-csv> <columnIndex>`,
    '',
    'Notes:',
    '  - columnIndex starts at 0',
    '  - CSV supports commas and quotes (") inside quoted fields',
    '  - Numbers can use "." or "," as decimal separator',
  ].join('\n');
  process.stderr.write(msg + '\n');
  process.exit(exitCode);
}

function parseCsvLine(line) {
  // RFC 4180-ish parser for a single line (no multiline quoted fields).
  const out = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        const next = line[i + 1];
        if (next === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === ',') {
      out.push(field);
      field = '';
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }

    field += ch;
  }

  out.push(field);
  return out;
}

function toNumber(raw) {
  const s = String(raw ?? '').trim();
  if (s === '') return null;

  // Remove spaces; allow thousands separators like "1 234" or "1_234".
  const compact = s.replace(/[\s_]+/g, '');

  // Prefer dot decimal; if no dot but has comma, treat comma as decimal separator.
  const normalized =
    compact.includes('.') ? compact.replace(/,/g, '') : compact.replace(',', '.');

  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2) usage(2);

  const filePath = args[0];
  const columnIndex = Number(args[1]);

  if (!Number.isInteger(columnIndex) || columnIndex < 0) {
    process.stderr.write('Error: columnIndex must be an integer >= 0\n');
    usage(2);
  }

  const stream = fs.createReadStream(filePath, { encoding: 'utf8' });
  stream.on('error', (err) => {
    process.stderr.write(`Error: cannot read file: ${err.message}\n`);
    process.exit(1);
  });

  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  let sum = 0;
  let lineNo = 0;

  for await (let line of rl) {
    lineNo++;
    if (lineNo === 1 && line.charCodeAt(0) === 0xfeff) {
      // Strip UTF-8 BOM if present.
      line = line.slice(1);
    }

    if (line.trim() === '') continue;

    const fields = parseCsvLine(line);
    const value = fields[columnIndex];
    const n = toNumber(value);
    if (n !== null) sum += n;
  }

  process.stdout.write(String(sum) + '\n');
}

main().catch((err) => {
  process.stderr.write(`Error: ${err && err.stack ? err.stack : String(err)}\n`);
  process.exit(1);
});

