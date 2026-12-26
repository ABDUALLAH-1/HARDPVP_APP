// Follows every plugin setting through the TypeScript types to the code that uses it.
// Used by the settings guard tests: a setting nothing reads is a switch that does nothing.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Interfaces that describe stored settings. */
const SETTING_TYPES = new Set([
  'GuildCoreSettings',
  'CommandOverrideConfig',
  'SecurityConfig',
  'PlayersConfig',
  'RanksConfig',
]);

/**
 * Returns the settings that no code in the given workspace uses, as "Interface.path.to.setting".
 * @param {'server' | 'web'} workspace
 */
export function findUnusedSettings(workspace) {
  const configPath = path.join(root, workspace, 'tsconfig.json');
  const config = ts.parseJsonConfigFileContent(
    ts.readConfigFile(configPath, ts.sys.readFile).config,
    ts.sys,
    path.dirname(configPath)
  );
  const program = ts.createProgram(
    config.fileNames.filter((file) => !file.includes('__tests__')),
    {
      ...config.options,
      noEmit: true,
      composite: false,
      rootDir: undefined,
      baseUrl: root,
      paths: { '@rockhard/shared': ['shared/src/index.ts'] },
    }
  );
  const checker = program.getTypeChecker();

  /** Declaration of a setting -> its name. */
  const settings = new Map();
  const collect = (members, prefix) => {
    for (const member of members) {
      if (!ts.isPropertySignature(member)) continue;
      const name = `${prefix}.${member.name.getText()}`;
      settings.set(member, name);
      const visit = (node) => (ts.isTypeLiteralNode(node) ? collect(node.members, name) : ts.forEachChild(node, visit));
      if (member.type) visit(member.type);
    }
  };
  for (const file of program.getSourceFiles()) {
    if (file.isDeclarationFile) continue;
    ts.forEachChild(file, (node) => {
      if (!ts.isInterfaceDeclaration(node)) return;
      if (SETTING_TYPES.has(node.name.text)) collect(node.members, node.name.text);
    });
  }

  const used = new Set();
  const markUsed = (symbol) => {
    for (const declaration of symbol?.declarations ?? []) {
      if (settings.has(declaration)) used.add(settings.get(declaration));
    }
  };
  /** Marks a property on every part of a union type. */
  const markProperty = (type, name) => {
    for (const part of type.isUnion() ? type.types : [type]) markUsed(part.getProperty(name));
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node)) {
      const assigned =
        ts.isBinaryExpression(node.parent) &&
        node.parent.left === node &&
        node.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken;
      if (!assigned) markProperty(checker.getTypeAtLocation(node.expression), node.name.text);
    } else if (ts.isElementAccessExpression(node)) {
      const key = checker.getTypeAtLocation(node.argumentExpression);
      for (const part of key.isUnion() ? key.types : [key]) {
        if (part.isStringLiteral()) markProperty(checker.getTypeAtLocation(node.expression), part.value);
      }
    } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      markProperty(checker.getTypeAtLocation(node.parent), (node.propertyName ?? node.name).getText());
    }
    ts.forEachChild(node, visit);
  };
  const source = `/${workspace}/src/`;
  for (const file of program.getSourceFiles()) {
    if (file.fileName.includes(source) && !file.fileName.includes('/db/models/')) visit(file);
  }

  return [...new Set(settings.values())].filter((name) => !used.has(name)).sort();
}
