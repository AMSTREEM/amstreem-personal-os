#!/usr/bin/env node
// §4.2 guard: AI-origin values must be rendered through <Ink>, never directly.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve('client/src');
const ignored = new Set(['Ink.tsx']);
const sourceFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(tsx|jsx)$/.test(entry.name) && !ignored.has(entry.name)) sourceFiles.push(full);
  }
}
walk(root);
const aiName = /^(?:ai[A-Z_].*|generated(?:Text|Content|Response)?|assistant(?:Text|Response)?|responseText)$/i;
const violations = [];
for (const file of sourceFiles) {
  const source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const aiImports = new Set();
  function collectImports(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && /(^|\\/)ai(\\/|$)/i.test(node.moduleSpecifier.text)) {
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) for (const item of bindings.elements) aiImports.add(item.name.text);
      if (node.importClause?.name) aiImports.add(node.importClause.name.text);
    }
    ts.forEachChild(node, collectImports);
  }
  collectImports(ast);
  function visit(node) {
    if (ts.isJsxExpression(node) && node.expression) {
      const names = [];
      function inspect(expr) {
        if (ts.isIdentifier(expr) && (aiName.test(expr.text) || aiImports.has(expr.text))) names.push(expr.text);
        if (ts.isPropertyAccessExpression(expr)) {
          if (aiName.test(expr.name.text)) names.push(expr.name.text);
          inspect(expr.expression);
        }
        if (ts.isElementAccessExpression(expr)) inspect(expr.expression);
        if (ts.isCallExpression(expr)) inspect(expr.expression);
      }
      inspect(node.expression);
      if (names.length) {
        let parent = node.parent;
        let insideInk = false;
        while (parent) {
          if (ts.isJsxElement(parent) || ts.isJsxSelfClosingElement(parent)) {
            const tag = (ts.isJsxElement(parent) ? parent.openingElement.tagName : parent.tagName).getText(ast);
            if (tag === 'Ink' || tag.endsWith('.Ink')) { insideInk = true; break; }
          }
          parent = parent.parent;
        }
        if (!insideInk) {
          const pos = ast.getLineAndCharacterOfPosition(node.getStart(ast));
          violations.push(`${path.relative(process.cwd(), file)}:${pos.line + 1} raw AI value (${[...new Set(names)].join(', ')}) must be wrapped in <Ink>`);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
}
if (violations.length) {
  console.error('Epistemic Ink lint failed:\n' + violations.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Epistemic Ink lint passed (${sourceFiles.length} TSX/JSX files scanned).`);
}
