#!/usr/bin/env node

import fs from 'fs';
import { validateZingGridHTML } from './validator.mjs';

const args = process.argv.slice(2);
const htmlFile = args.find(a => !a.startsWith('--'));

if (!htmlFile) {
  console.error('Usage: zinggrid-validator <file.html>');
  process.exit(1);
};

if (!fs.existsSync(htmlFile)) {
  console.error('\n❌ Errors');
  console.error(`  - FILE_NOT_FOUND_ERROR: File "${htmlFile}" was not found`);
  process.exit(1);
};

const html = fs.readFileSync(htmlFile, 'utf8');

const result = await validateZingGridHTML(html, {
  skipInvalidAttributes: args.includes('--skip-invalid-attributes'),
  noWarnings: args.includes('--no-warnings'),
  allowCommonAttributes: args.includes('--allow-common-attributes'),
  allowAttributes:
    args
      .find(a => a.startsWith('--allow-attributes='))
      ?.replace('--allow-attributes=', '')
      .split(',')
      .map(a => a.trim()) ?? []
});

if (result.errors.length) {
  console.error('\n❌ Errors');
  for (const e of result.errors) {
    console.error('  -', `${e.type}: ${e.message}`);
  };
};

if (!result.noWarnings && result.warnings.length) {
  console.warn('\n⚠️ Warnings');
  for (const w of result.warnings) {
    console.warn('  -', `${w.type}: ${w.message}`);
  };
}
;
if (!result.errors.length && !result.warnings.length) {
  console.log('✅ No CEM issues found');
};

process.exit(result.errors.length ? 1 : 0);
