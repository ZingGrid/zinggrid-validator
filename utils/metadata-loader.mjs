import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export async function loadMetadata() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));

  if (process.env.ZG_METADATA_MODE === 'debug') {
    // Debug: local resources
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../resources/custom-elements.json'), 'utf8'));
    const cms = JSON.parse(fs.readFileSync(path.join(__dirname, '../resources/content-model-schema.json'), 'utf8'));
    const capabilities = JSON.parse(fs.readFileSync(path.join(__dirname, '../resources/capabilities-metadata.json'), 'utf8'));
    const features = JSON.parse(fs.readFileSync(path.join(__dirname, '../resources/features-registry.json'), 'utf8'));
    return { manifest, cms, capabilities, features };
  } else {
    // Prod: read from node_modules
    const { cms, capabilities, features } = await import('zinggrid-metadata');
    const manifestUrl = await import.meta.resolve('zinggrid-cem/custom-elements.json', import.meta.url);
    const manifest = JSON.parse(fs.readFileSync(fileURLToPath(manifestUrl), 'utf8'));
    return { manifest, cms, capabilities, features };
  }
}
