import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateFile } from '../validator/validator.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const filePath = path.join(__dirname, 'fixtures', 'zing-grid--zg-pager--error.html');

let result = await validateFile(filePath);
console.log('Success:', result.success);
console.log('Errors:', result.errors);
console.log('Warnings:', result.warnings);
