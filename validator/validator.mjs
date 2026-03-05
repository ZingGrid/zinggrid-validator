#!/usr/bin/env node

// #region ZingGrid HTML Validator Description
/**
 * ZingGrid HTML Validator
 *
 * Description:
 * ------------
 * This script validates ZingGrid-generated HTML files against the official
 * ZingGrid Custom Elements Manifest (CEM), Content Model Schema (CMS), and capabilities metadata. It ensures
 * that generated markup:
 *   - Uses only valid ZingGrid components
 *   - Uses only attributes defined for each component
 *   - Uses attribute values that conform to the CEM type definitions
 *   - Satisfies required parent-child relationships
 *   - Enforces boolean presence attribute semantics
 *
 * Usage:
 *   node validator.mjs <file.html>
 *
 * Validator Error Types:
 * ------------------
 * PRESENCE_ATTRIBUTE_ERROR
 * INVALID_ATTRIBUTE_ERROR
 * INVALID_ATTRIBUTE_VALUE_ERROR
 * ATTRIBUTE_DEPENDENCY_ERROR
 * INCOMPATIBILITY_ATTRIBUTES_ERROR
 * REQUIRED_ELEMENT_PARENT_ERROR
 * REQUIRED_ATTRIBUTE_ERROR
 * INVALID_ELEMENT_CHILD_ERROR
 * COMPONENT_MISSING_ATTRIBUTE_ERROR
 * FILE_NOT_FOUND_ERROR
 * UNKNOWN_ERROR
 * 
 * Validator Warning Types:
 * INVALID_ATTRIBUTE_VALUE_WARNING
 * NOT_RECOMMENDED_ATTRIBUTE_WARNING
 *
 * Output:
 * -------
 * - Errors are printed to stderr with structured error types and messages
 * - Warnings are printed to stderr
 * - Exit code 0 if no errors, 1 if errors exist
 */
// #endregion

import fs from 'fs';
import { parseDocument, DomUtils } from 'htmlparser2';
import { loadMetadata } from '../utils/metadata-loader.mjs';

const { manifest, cms, capabilities, features } = await loadMetadata();

export async function validateFile(htmlFile, args = [], { cli = false } = {}) {
  //
  // ─── CLI ARGUMENTS ──────────────────────────────────────────────────────────────
  //

  const htmlFileArg = htmlFile;

  if (!htmlFileArg) {
    if (cli) console.error('Usage: node validator.mjs <file.html> [flags]');
    if (cli) process.exit(1);
    return { errors: [], warnings: [], success: false };
  };

  if (!fs.existsSync(htmlFileArg)) {
    const errObj = {
      type: 'FILE_NOT_FOUND_ERROR',
      message: `File "${htmlFileArg}" was not found`,
      element: null
    };

    if (cli) {
      console.error('\n❌ Errors');
      console.error('  -', `${errObj.type}: ${errObj.message}`);
      process.exit(1);
    }
    return { errors: [errObj], warnings: [], success: false };
  };

  const SKIP_INVALID_ATTRIBUTE = args.includes('--skip-invalid-attributes');
  const NO_WARNINGS = args.includes('--no-warnings');
  const ALLOW_COMMON_ATTRIBUTES = args.includes('--allow-common-attributes');

  const USER_ALLOWED_ATTRIBUTES = args
    .find(a => a.startsWith('--allow-attributes='))
    ?.replace('--allow-attributes=', '')
    .split(',')
    .map(a => a.trim()) ?? [];

  //
  // ─── CONSTANTS ──────────────────────────────────────────────────────────────────
  //

  const COMMON_ATTRIBUTES = new Set([
    'id',
    'class',
    'style',
    'title',
    'hidden',
    'role',
    'tabindex'
  ]);

  const libraryComponents = new Set(
    cms.components.map(c => c.name)
  );

  //
  // ─── HELPERS ────────────────────────────────────────────────────────────────────
  //

  function toKebabTagName(name) {
    return name
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
      .replace(/([a-z\d])([A-Z])/g, '$1-$2')
      .toLowerCase();
  };

  function isComponent(name) {
    return name === 'zing-grid' || name.startsWith('zg-');
  };

  function parseType(typeText) {
    const parts = (typeText || '')
      .split('|')
      .map(p => p.trim());

    return {
      enums: parts
        .filter(p => p.startsWith('"') && p.endsWith('"'))
        .map(p => p.slice(1, -1).trim()),
      allowsString: parts.includes('string'),
      allowsNumber: parts.includes('number'),
      allowsArray: parts.includes('array'),
      allowsObject: parts.includes('object'),
      isBoolean: parts.includes('boolean')
    };
  };

  function validateValue(typeText, value) {
    const {
      enums,
      allowsString,
      allowsNumber,
      allowsArray,
      allowsObject,
      isBoolean
    } = parseType(typeText);

    if (enums.includes(value)) return true;

    if (isBoolean && (value === '' || value === 'true' || value === 'false')) {
      return true;
    };

    if (allowsNumber && value.trim() !== '' && !isNaN(value)) {
      return true;
    };

    if (allowsArray || allowsObject) {
      try {
        const parsed = JSON.parse(value.trim());

        if (allowsArray && Array.isArray(parsed)) return true;

        if (
          allowsObject &&
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed)
        ) return true;
      } catch {}
    };

    if (allowsString) {
      if (enums.length) return 'warn';
      return true;
    };

    return false;
  };

  //
  // ─── RULE EVALUATION ────────────────────────────────────────────────────────────
  //

  function evaluateRule(el, rule) {
    const parts = rule.split(':');

    if (parts.length === 1) {
      const [first] = parts;

      if (isComponent(first)) {
        return getRelatedComponents(el, first).length > 0;
      };

      return first in (el.attribs || {});
    };

    if (parts.length === 2) {
      const [first, second] = parts;

      if (isComponent(first)) {
        return getRelatedComponents(el, first)
          .some(rc => second in (rc.attribs || {}));
      };

      return el.attribs?.[first] === second;
    };

    if (parts.length === 3) {
      const [component, attr, value] = parts;

      if (!isComponent(component)) return false;

      return getRelatedComponents(el, component)
        .some(rc => rc.attribs?.[attr] === value);
    };

    return false;
  };

  //
  // ─── TREE BUILDING ──────────────────────────────────────────────────────────────
  //

  function buildTree(node, parent = null) {
    const children = (node.children || [])
      .filter(c => c.type === 'tag')
      .map(child => buildTree(child, node));

    return {
      name: node.name,
      attribs: node.attribs || {},
      children,
      parent
    };
  };

  function findZingGrids(node, results = []) {
    if (node.type === 'tag' && node.name === 'zing-grid') {
      results.push(buildTree(node));
    };

    (node.children || []).forEach(child => findZingGrids(child, results));

    return results;
  };

  function getRelatedComponents(el, tag) {
    let root = el;
    while (root.parent && root.name !== 'zing-grid') {
      root = root.parent;
    };

    if (root.name !== 'zing-grid') {
      root = el;
    };

    const stack = [root];
    const results = [];
    while (stack.length) {
      const node = stack.pop();

      if (node.name === tag) {
        results.push(node);
      };

      if (node.children) {
        stack.push(...node.children);
      };
    }

    return results;
  };

  //
  // ─── METADATA INDEXING ─────────────────────────────────────────────────────────
  //

  function indexComponents() {
    const map = new Map();
    for (const mod of manifest.modules ?? []) {
      for (const decl of mod.declarations ?? []) {
        if (!decl.customElement || !decl.attributes) continue;

        const tagName = decl.tagName;
        const kebabName = toKebabTagName(decl.name);

        if (capabilities[kebabName]) {
          const capabilityMap = Object.fromEntries(
            capabilities[kebabName].map(c => [
              c.id,
              {
                requiredAttributes: c.requiredAttributes,
                disallowedAttributes: c.disallowedAttributes,
                notes: c.notes
              }
            ])
          );

          const featuresMap = Object.fromEntries(
            features.features[kebabName].map(f => [
              f.id,
              {
                severity: f.severity,
                notes: f.notes
              }
            ])
          );

          decl.attributes = decl.attributes.map(attr => {
            const cap = capabilityMap[attr.name];
            const fea = featuresMap[attr.name];
            if (cap) attr = { ... attr, ...cap };
            if (fea) attr = { ... attr, ...fea };
            return attr;
          });
        };

        map.set(tagName, decl);
      };
    };

    return map;
  };


  //
  // ─── STRUCTURAL VALIDATION ─────────────────────────────────────────────────────
  //

  function validateComponent(node, parent = null) {
    const component = cms.components
      .find(c => c.name === node.name);

    if (!component) return [];

    const errors = [];
    validateParent(node, parent, component, errors);
    validateChildren(node, component, errors);
    validateRequiredAttributes(node, component, errors);
    return errors;
  };

  function validateParent(node, parent, component, errors) {
    if (!component.requiredParent) return;

    const allowedParents =
      (Array.isArray(component.requiredParent)
        ? component.requiredParent
        : [component.requiredParent])
        .filter(Boolean)
        .map(toKebabTagName);

    const parentName = parent ? toKebabTagName(parent.name) : null;
    if (allowedParents.length &&
      (!parentName || !allowedParents.includes(parentName))
    ) {
      errors.push({
        type: 'REQUIRED_ELEMENT_PARENT_ERROR',
        message: `<${node.name}> must be a child of <${allowedParents.join('|')}>`,
        element: node.name
      });
    };
  };

  function validateChildren(node, component, errors) {
    component.requiredChildren?.forEach(reqChild => {
      if (!node.children.some(c => c.name === reqChild)) {
        errors.push({
          type: 'REQUIRED_ELEMENT_PARENT_ERROR',
          message: `<${reqChild}> must be a child of <${node.name}>`,
          element: node.name
        });
      };
    });

    for (const child of node.children) {
      const isLibrary = libraryComponents.has(child.name);
      const allowed = component.allowedChildren || [];
      const wildcard = allowed.includes('*');

      if (!wildcard) {
        if (isLibrary) {
          if (!allowed.includes(child.name)) {
            errors.push({
              type: 'INVALID_ELEMENT_CHILD_ERROR',
              message: `<${child.name}> cannot be a child of <${node.name}>`,
              element: node.name
            });
          };
        } else {
          errors.push({
            type: 'INVALID_FOREIGN_CHILD_ERROR',
            message: `<${child.name}> is not allowed inside <${node.name}>`,
            element: node.name
          });
        }
      };

      if (isLibrary) {
        errors.push(...validateComponent(child, node));
      };
    }
  };

  function validateRequiredAttributes(node, component, errors) {
    component.requiredAttributes?.forEach(attr => {
      if (!(attr in node.attribs)) {
        errors.push({
          type: 'COMPONENT_MISSING_ATTRIBUTE_ERROR',
          message: `<${node.name}> must include required attribute "${attr}"`,
          element: node.name
        });
      };
    });
  };

  //
  // ─── ATTRIBUTE VALIDATION ──────────────────────────────────────────────────────
  //

  function validateAttributes(el, component, errors, warnings) {
    const tag = el.name;

    // ─── SERVER_RENDERED_FATAL ─────────────────────────
    if (tag === 'zing-grid' && 'server-rendered' in (el.attribs || {})) {
      console.error('\n❌ Errors');
      console.error('  - SERVER_RENDERED_ERROR: <zing-grid>: Server-rendered grids contain pre-built HTML and cannot be validated; use only dynamically-generated grids.');
      process.exit(1); // stop execution immediately
    };

    const attrDefs = new Map(
      (component.attributes ?? []).map(a => [a.name, a])
    );

    for (const [name, value] of Object.entries(el.attribs ?? {})) {
      const def = attrDefs.get(name);
      if (!def) {
        if (SKIP_INVALID_ATTRIBUTE) continue;
        if (ALLOW_COMMON_ATTRIBUTES && COMMON_ATTRIBUTES.has(name)) continue;
        if (USER_ALLOWED_ATTRIBUTES.includes(name)) continue;

        errors.push({
          type: 'INVALID_ATTRIBUTE_ERROR',
          message: `<${tag}>: unknown attribute "${name}"`,
          element: tag,
          attribute: name
        });

        continue;
      };

      validateAttributeValue(tag, name, value, def, errors, warnings);
      validatePresenceAttribute(tag, name, value, def, errors);
      validateDependencies(tag, name, el, def, errors);
      validateIncompatibilities(tag, name, el, def, errors);
      validateSeverityWarning(tag, name, def, warnings);
    };
  };

  function validateAttributeValue(tag, name, value, def, errors, warnings) {
    if (!def.type?.text) return;

    const result = validateValue(def.type.text, value);

    if (result === false) {
      errors.push({
        type: 'INVALID_ATTRIBUTE_VALUE_ERROR',
        message: `<${tag}>: invalid value "${value}" for "${name}" (expected ${def.type.text})`,
        element: tag,
        attribute: name,
        value
      });
    } else if (result === 'warn') {
      warnings.push({
        type: 'INVALID_ATTRIBUTE_VALUE_WARNING',
        message:
          `<${tag}>: "${value}" is not a predefined value for "${name}" (allowed: ${def.type.text})`,
        element: tag,
        attribute: name,
        value
      });
    };
  };

  function validatePresenceAttribute(tag, name, value, def, errors) {
    const { isBoolean } = parseType(def.type?.text || '');

    if (isBoolean && value === 'true') {
      errors.push({
        type: 'PRESENCE_ATTRIBUTE_ERROR',
        message: `Boolean presence attribute "${name}" must not be explicitly set to "true" on <${tag}>`,
        element: tag,
        attribute: name
      });
    };
  };

  function validateDependencies(tag, name, el, def, errors) {
    if (def.requiredAttributes?.allOf) {
      const missing = def.requiredAttributes.allOf
        .filter(rule => !evaluateRule(el, rule));

      if (missing.length) {
        errors.push({
          type: 'ATTRIBUTE_DEPENDENCY_ERROR',
          message: `The "${name}" attribute requires all of the attribute(s) to be enabled: ${missing.join(', ')}`,
          element: tag,
          attribute: name
        });
      };
    };

    if (def.requiredAttributes?.oneOf) {
      const hasArray = def.requiredAttributes.oneOf.some(el => Array.isArray(el));
      let rules = def.requiredAttributes.oneOf;
      let satisfied = null;

      if (hasArray) {
        def.requiredAttributes.oneOf
          .forEach(group => {
            rules = Array.isArray(group) ? group : [group];
            satisfied = rules.some(rule => evaluateRule(el, rule));
          });
      } else {
        satisfied = def.requiredAttributes.oneOf.some(rule => evaluateRule(el, rule));
      };

      if (!satisfied) {
        errors.push({
          type: 'REQUIRED_ATTRIBUTE_ERROR',
          message: `The "${name}" attribute requires one of the attribute(s) to be enabled: ${rules.join(', ')}`,
          element: tag,
          attribute: name
        });
      };
    };
  };

  function validateIncompatibilities(tag, name, el, def, errors) {
    const found =
      (def.disallowedAttributes || [])
        .filter(rule => evaluateRule(el, rule));

    if (!found.length) return;

    errors.push({
      type: 'INCOMPATIBILITY_ATTRIBUTES_ERROR',
      message: `The "${name}" is incompatible with ${found.join(', ')}`,
      element: tag,
      attribute: name
    });
  };

  function validateSeverityWarning(tag, name, def, warnings) {
    if (def.severity === 'warning') {
      warnings.push({
        type: 'NOT_RECOMMENDED_ATTRIBUTE_WARNING',
        message: `<${tag}>: "${name}" is not recommended. ${def.notes || ''}`.trim(),
        element: tag,
        attribute: name
      });
    };
  };

  // ─── MAIN EXECUTION ────────────────────────────────────────────────────────────
  //

  const html = fs.readFileSync(htmlFileArg, 'utf8');
  const errors = [];
  const warnings = [];
  const document = parseDocument(html);
  const components = indexComponents();
  const roots = findZingGrids(document);

  roots.forEach(root =>
    errors.push(...validateComponent(root))
  );

  const elements = DomUtils.findAll(() => true, document.children);

  for (const el of elements) {
    if (!el.name) continue;

    const component = components.get(el.name);

    if (!component) continue;

    validateAttributes(
      el,
      component,
      errors,
      warnings
    );
  };

  //
  // ─── OUTPUT ────────────────────────────────────────────────────────────────────
  //

  if (cli) {
    if (errors.length) {
      console.error('\n❌ Errors');
      for (const e of errors) {
        console.error('  -', `${e.type}: ${e.message}`);
      };
    };

    if (!NO_WARNINGS && warnings.length) {
      console.warn('\n⚠️ Warnings');
      for (const w of warnings) {
        console.warn('  -', `${w.type}: ${w.message}`);
      };
    };

    if (!errors.length && !warnings.length) {
      console.log('✅ No CEM issues found');
    };

    process.exit(errors.length ? 1 : 0);
  };

  return { errors, warnings, success: errors.length === 0 };
};

//
// ─── CLI MODE ──────────────────────────────────────────────────────────────────
//

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const htmlFile = args.find(a => !a.startsWith('--'));

  await validateFile(htmlFile, args, { cli: true });
};
