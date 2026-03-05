import { test, describe } from 'node:test';
import assert from 'node:assert';
import { execa } from 'execa';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const validatorPath = path.resolve(__dirname, '../validator/validator.mjs');
const fixturesDir = path.resolve(__dirname, './fixtures');

async function runValidator(file, flags = []) {
  return execa('node', [validatorPath, file, ...flags], {
    reject: false,
    env: {
      ZG_METADATA_MODE: process.env.ZG_METADATA_MODE || 'prod'
    }
  });
}

export function assertErrorCount(output, expectedCount) {
  const matches = output.match(/^\s*-\s+(.*(ERROR|WARNING).*)$/gm) ?? [];
  const actualCount = matches.length;

  assert.equal(
    actualCount,
    expectedCount,
    `Expected ${expectedCount} error(s), but found ${actualCount}\n\nErrors found:\n${matches.join('\n') || 'None'}`
  );

  return matches;
}

describe('General Valid Cases', () => {
  test('ZingGrid: Valid HTML should pass', async () => {
    const file = path.join(fixturesDir, 'zing-grid--basic--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });
});

describe('FILE_NOT_FOUND_ERROR', () => {
  test('Invalid file should error ', async () => {
    const file = path.join(fixturesDir, 'invalid_file.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /FILE_NOT_FOUND_ERROR: File ".*\/zinggrid-validator\/test\/fixtures\/invalid_file.html" was not found/);
    assertErrorCount(result.stderr, 1);
  });
});

describe('PRESENCE_ATTRIBUTE_ERROR', () => {
  test('ZingGrid: Presence attribute should warn', async () => {
    const file = path.join(fixturesDir, 'zing-grid--boolean-set-true--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /PRESENCE_ATTRIBUTE_ERROR: Boolean presence attribute "sort" must not be explicitly set to "true" on <zing-grid>/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZGColumn: Presence attribute should warn', async () => {
    const file = path.join(fixturesDir, 'zg-column--boolean-set-true--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /PRESENCE_ATTRIBUTE_ERROR: Boolean presence attribute "filter" must not be explicitly set to "true" on <zg-column>/);
    assertErrorCount(result.stderr, 1);
  });
});

describe('INVALID_ATTRIBUTE_ERROR', () => {
  test('ZingGrid: Valid HTML attributes should pass', async () => {
    const file = path.join(fixturesDir, 'zing-grid--html-attributes--valid.html');
    const result = await runValidator(file, ['--allow-common-attributes']);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZingGrid: Valid drilldown HTML attributes (id, class, role) should pass', async () => {
    const file = path.join(fixturesDir, 'zing-grid--drilldown-html-attributes--valid.html');
    const result = await runValidator(file, ['--allow-common-attributes']);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZingGrid: Custom attributes (custom-attr) should pass with --custom-attributes flag', async () => {
    const file = path.join(fixturesDir, 'zing-grid--custom-attribute--valid.html');
    const result = await runValidator(file, ['--allow-attributes=custom-attr']);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZingGrid: Invalid attribute (layout-mode) should error', async () => {
    const file = path.join(fixturesDir, 'zing-grid--unknown-layout-mode--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zing-grid>: unknown attribute "layout-mode"/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZingGrid: Valid HTML attributes (id, class) should error (without flags)', async () => {
    const file = path.join(fixturesDir, 'zing-grid--html-attributes--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zing-grid>: unknown attribute "id"/);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zing-grid>: unknown attribute "class"/);
    assertErrorCount(result.stderr, 2);
  });

  test('ZingGrid: Valid drilldown HTML attributes (id, class, role) should error (without flags)', async () => {
    const file = path.join(fixturesDir, 'zing-grid--drilldown-html-attributes--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zing-grid>: unknown attribute "id"/);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zing-grid>: unknown attribute "class"/);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zg-button>: unknown attribute "role"/);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zg-button>: unknown attribute "role"/);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zing-grid>: unknown attribute "id"/);
    assertErrorCount(result.stderr, 5);
  });

  test('ZingGrid: Custom attributes (custom-attr) should error', async () => {
    const file = path.join(fixturesDir, 'zing-grid--custom-attribute--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zing-grid>: unknown attribute "custom-attr"/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZGPager: Invalid attribute (navigation-type) should error', async () => {
    const file = path.join(fixturesDir, 'zg-pager--unknown-navigation-type--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_ERROR: <zg-pager>: unknown attribute "navigation-type"/);
    assertErrorCount(result.stderr, 1);
  });
});

describe('INVALID_ATTRIBUTE_VALUE_ERROR', () => {
  test('ZingGrid: Valid attribute and attribute value (layout-controsl="disabled") should pass', async () => {
    const file = path.join(fixturesDir, 'zing-grid--layout-controls-disabled--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZingGrid: Valid data attribute value (aa) should pass', async () => {
    const file = path.join(fixturesDir, 'zing-grid--data-aa--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assertErrorCount(result.stderr, 0);
  });

  test('ZingGrid: Valid data attribute value (aoo) should pass', async () => {
    const file = path.join(fixturesDir, 'zing-grid--data-aoo--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assertErrorCount(result.stderr, 0);
  });

  test('ZingGrid: Valid data attribute value (ooo) should pass', async () => {
    const file = path.join(fixturesDir, 'zing-grid--data-ooo--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assertErrorCount(result.stderr, 0);
  });

  test('ZGColumn: Valid number width value should pass', async () => {
    const file = path.join(fixturesDir, 'zg-column--width-num--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZingGrid: Invalid attribute data value should error', async () => {
    const file = path.join(fixturesDir, 'zing-grid--data--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_VALUE_ERROR: <zing-grid>: invalid value "not valid" for "data" \(expected array \| object\)/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZingGrid: Invalid attribute layout value should error', async () => {
    const file = path.join(fixturesDir, 'zing-grid--layout-invalid-compact--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_VALUE_ERROR: <zing-grid>: invalid value "compact" for "layout" \(expected "card" \| "row"\)/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZGCaption: Invalid attribute position value should error', async () => {
    const file = path.join(fixturesDir, 'zg-caption--position-invalid-left-right--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_VALUE_ERROR: <zg-caption>: invalid value "left-right" for "position" \(expected "top" \| "bottom" \| "both"\)/);
    assertErrorCount(result.stderr, 1);
  });
});

describe('INVALID_ATTRIBUTE_VALUE_WARNING', () => {
  test('ZingGrid: Invalid attribute value (theme="custom") should pass with --no-warning flag', async () => {
    const file = path.join(fixturesDir, 'zing-grid--theme-custom--warning.html');
    const result = await runValidator(file, ['--no-warnings']);

    assert.strictEqual(result.exitCode, 0);
    assertErrorCount(result.stderr, 0);
  });

  test('ZingGrid: Invalid theme attribute value should warn', async () => {
    const file = path.join(fixturesDir, 'zing-grid--theme-custom--warning.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stderr, /INVALID_ATTRIBUTE_VALUE_WARNING: <zing-grid>: "customTheme" is not a predefined value for "theme" \(allowed: "android" \| "black" \| "default" \| "dark" \| "ios" \| string\)/);
    assertErrorCount(result.stderr, 1);
  });
});

describe.only('NOT_RECOMMENDED_ATTRIBUTE_WARNING', () => {
  test('ZingGrid: Not recommended columns attribute not warn with flags', async () => {
    const file = path.join(fixturesDir, 'zing-grid--columns--warning.html');
    const result = await runValidator(file, ['--no-warnings']);

    assert.strictEqual(result.exitCode, 0);
    assertErrorCount(result.stderr, 0);
  });
  test('ZingGrid: Not recommended columns attribute should warn', async () => {
    const file = path.join(fixturesDir, 'zing-grid--columns--warning.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stderr, /NOT_RECOMMENDED_ATTRIBUTE_WARNING: <zing-grid>: "columns" is not recommended. Recommended to features on `<zg-column>` instead.\nColumns are set with `ZGColumn\[index\]` based on dataset./);
    assertErrorCount(result.stderr, 1);
  });
});

describe('ATTRIBUTE_DEPENDENCY_ERROR', () => {
  test('ZingGrid: Required pager attribute should pass', async () => {
    const file = path.join(fixturesDir, 'zing-grid--pager-type-with-pager--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
  });

  test('ZGCard: Required attributes (editor + layout) should pass', async () => {
    const file = path.join(fixturesDir, 'zg-card--requires-oneOf-groups--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZGColumn: Required attribute value should pass', async () => {
    const file = path.join(fixturesDir, 'zg-column--type-image--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZGColumn: Two required attributes (type-element) should pass', async () => {
    const file = path.join(fixturesDir, 'zg-column--type-element-attribute-value--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZGColumn: Required editor attribute should pass - editor', async () => {
    const file = path.join(fixturesDir, 'zg-column--editor-template-with-editor--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
  });

  test('ZGColumn: Required zg-column[editor] attribute should pass - type:editor', async () => {
    const file = path.join(fixturesDir, 'zg-column--editor-template-with-zg-column-editor--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
  });

  test('ZGColumn: Required attribute should pass - zing-grid:editor-controls', async () => {
    const file = path.join(fixturesDir, 'zg-column--editor-template-with-editor-controls--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
  });

  test('ZGParam: Required value attribute should pass', async () => {
    const file = path.join(fixturesDir, 'zg-param--name-with-value--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
  });

  test('ZingGrid: Missing required pager attribute should error', async () => {
    const file = path.join(fixturesDir, 'zing-grid--pager-type-missing-pager--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /ATTRIBUTE_DEPENDENCY_ERROR: The "pager-type" attribute requires all of the attribute\(s\) to be enabled: pager/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZGCard: Required attributes (editor + layout) should error', async () => {
    const file = path.join(fixturesDir, 'zg-card--requires-oneOf-groups--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /REQUIRED_ATTRIBUTE_ERROR: The "editor" attribute requires one of the attribute\(s\) to be enabled: zing-grid:editor, zing-grid:editor-controls/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZGParam: Missing required value attribute should error', async () => {
    const file = path.join(fixturesDir, 'zg-param--name-missing-value--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /ATTRIBUTE_DEPENDENCY_ERROR: The "name" attribute requires all of the attribute\(s\) to be enabled: value/);
    assert.match(result.stderr, /COMPONENT_MISSING_ATTRIBUTE_ERROR: <zg-param> must include required attribute "value"/);
    assertErrorCount(result.stderr, 2);
  });

  test('ZGColumn: Missing required editor attribute should error', async () => {
    const file = path.join(fixturesDir, 'zg-column--editor-template-missing-editor--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /REQUIRED_ATTRIBUTE_ERROR: The "editor-template" attribute requires one of the attribute\(s\) to be enabled: editor, zg-column:type:editor, zing-grid:editor-controls/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZGColumn: Two required attributes (type-element) should error', async () => {
    const file = path.join(fixturesDir, 'zg-column--type-element-attribute-value--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /ATTRIBUTE_DEPENDENCY_ERROR: The "type-element-attribute-name" attribute requires all of the attribute\(s\) to be enabled: type-element-tag-name/);
    assertErrorCount(result.stderr, 1);
  });
});

describe('INCOMPATIBILITY_ATTRIBUTES_ERROR', () => {
  test('ZingGrid: Attribute incompatibility (compact + row-height) should error', async () => {
    const file = path.join(fixturesDir, 'zing-grid--compact-with-row-height--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "compact" is incompatible with row-height/);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "row-height" is incompatible with compact/);
    assertErrorCount(result.stderr, 2);
  });

  test('ZingGrid + ZGPager: Invalid attribute (pager + ZGPager) should error', async () => {
    const file = path.join(fixturesDir, 'zing-grid--zg-pager--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "pager" is incompatible with zg-pager/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZGColumn: Attribute incompatibility (filter-buttons + ZingGrid[header-row-hide]) should error', async () => {
    const file = path.join(fixturesDir, 'zg-column--filter-buttons-with-header-row-hide--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "filter-buttons" is incompatible with zing-grid:header-row-hide/);
    assertErrorCount(result.stderr, 1);
  });

  test('ZGData: Attribute incompatibility (data + src) should error - data', async () => {
    const file = path.join(fixturesDir, 'zg-data--data-with-src--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "data" is incompatible with src/);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "src" is incompatible with data/);
    assertErrorCount(result.stderr, 2);
  });

  test('ZGData: Attribute incompatibility (data + ZingGrid[data]) should error - zing-grid:data', async () => {
    const file = path.join(fixturesDir, 'zg-data--data-with-zing-grid-data--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "data" is incompatible with zg-data:src/);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "src" is incompatible with zing-grid:data/);
    assertErrorCount(result.stderr, 2);
  });

  test('ZGData: Attribute incompatibility should error (data + ZingGrid[src]) - zing-grid:src', async () => {
    const file = path.join(fixturesDir, 'zg-data--data-with-zing-grid-src--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "src" is incompatible with zg-data:src/);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "src" is incompatible with zing-grid:src/);
    assertErrorCount(result.stderr, 2);
  });

  test('ZGData: Attribute incompatibility (data + ZGParam[name="src"]) should error - zg-param:name:src', async () => {
    const file = path.join(fixturesDir, 'zg-data--data-with-zg-param-name-src--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INCOMPATIBILITY_ATTRIBUTES_ERROR: The "src" is incompatible with zg-param:name:src/);
    assertErrorCount(result.stderr, 1);
  });
});

describe('COMPONENT_MISSING_ATTRIBUTE_ERROR', () => {
  test('ZGParam: Missing required attributes should error', async () => {
    const file = path.join(fixturesDir, 'zg-param--missing-required--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /COMPONENT_MISSING_ATTRIBUTE_ERROR: <zg-param> must include required attribute "name"/);
    assert.match(result.stderr, /COMPONENT_MISSING_ATTRIBUTE_ERROR: <zg-param> must include required attribute "value"/);
    assertErrorCount(result.stderr, 2);
  });
});

describe('Parent Validation', () => {
  test('ZGFooter: Non-Zing-Grid element in ZGFooter should pass', async () => {
    const file = path.join(fixturesDir, 'zg-footer--div--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZGMenuItem: Valid HTML should pass', async () => {
    // Edge case where ZGMenuItem could have ZGMenuGroup and ZGMenu
    const file = path.join(fixturesDir, 'zg-menu-item--basic--valid.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 0);
    assert.match(result.stdout, /No CEM issues/);
  });

  test('ZGColumn: Missing ZGColgroup parent element should error', async () => {
    const file = path.join(fixturesDir, 'zg-column--missing-zg-colgroup-parent--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ELEMENT_CHILD_ERROR: <zg-column> cannot be a child of <zing-grid>/);
    assert.match(result.stderr, /REQUIRED_ELEMENT_PARENT_ERROR: <zg-column> must be a child of <zg-colgroup>/);
    assertErrorCount(result.stderr, 2);
  });

  test('ZGParam: Missing ZGData parent element should error', async () => {
    const file = path.join(fixturesDir, 'zg-param--missing-zg-data-parent--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /INVALID_ELEMENT_CHILD_ERROR: <zg-param> cannot be a child of <zing-grid>/);
    assert.match(result.stderr, /REQUIRED_ELEMENT_PARENT_ERROR: <zg-param> must be a child of <zg-data>/);
    assertErrorCount(result.stderr, 2);
  });
});

describe('SERVER_RENDERED_ERROR', () => {
  test('ZingGrid: Server-rendered grid should error', async () => {
    const file = path.join(fixturesDir, 'zing-grid--server-rendered--error.html');
    const result = await runValidator(file);

    assert.strictEqual(result.exitCode, 1);
    assert.match(result.stderr, /SERVER_RENDERED_ERROR: <zing-grid>: Server-rendered grids contain pre-built HTML and cannot be validated./);
    assertErrorCount(result.stderr, 1);
  });
});
