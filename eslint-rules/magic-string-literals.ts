// Decides which string literals the no-magic-string rule looks at; the why is in docs/dev/LINT_RULES.md.
export const MIN_SHARED_LENGTH = 3;

export type Node = {
  type: string;
  parent?: Node | null;
  value?: unknown;
  key?: Node | null;
  id?: Node | null;
  name?: unknown;
  kind?: string;
  source?: Node | null;
  test?: Node | null;
  property?: Node | null;
  computed?: boolean;
  callee?: Node | null;
  arguments?: readonly Node[];
  left?: Node | null;
  right?: Node | null;
  operator?: string;
  argument?: Node | null;
  discriminant?: Node | null;
  init?: Node | null;
  directive?: string;
  typeAnnotation?: Node | null;
  typeName?: Node | null;
  imported?: Node | null;
  local?: Node | null;
  exported?: Node | null;
  body?: unknown;
};

/** Why a literal is reported: it is compared or switched on, or it is long enough to count across files. */
export type LiteralUse = "compared" | "shareable";

const EQUALITY_OPERATORS = new Set(["===", "!==", "==", "!="]);
const TRANSLATE_FUNCTION = "t";
const CLASS_ATTRIBUTE = "class";
const TYPEOF_OPERATOR = "typeof";
const CONST_KIND = "const";
const TEST_RUNNER = "vitest";
/** DOM calls whose string arguments are the platform's own vocabulary: tag and event names. */
const DOM_VOCABULARY_METHODS = new Set([
  "createElement",
  "createElementNS",
  "addEventListener",
  "removeEventListener",
]);

const MODULE_SPECIFIER_PARENTS = new Set([
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportAllDeclaration",
  "ImportExpression",
  "TSExternalModuleReference",
]);
const KEYED_PARENTS = new Set([
  "Property",
  "PropertyDefinition",
  "MethodDefinition",
  "TSPropertySignature",
  "TSAbstractPropertyDefinition",
  "TSModuleDeclaration",
]);
const SPECIFIER_PARENTS = new Set(["ImportSpecifier", "ExportSpecifier"]);
/** Nodes a constant's data passes through between the literal and its `const` declarator. */
const DATA_CONTAINERS = new Set([
  "ArrayExpression",
  "ObjectExpression",
  "Property",
  "TSAsExpression",
  "TSSatisfiesExpression",
]);

function ancestors(node: Node): Node[] {
  const chain: Node[] = [];
  for (let current = node.parent; current; current = current.parent) chain.push(current);
  return chain;
}

const isTypeof = (node: Node | null | undefined) =>
  node?.type === "UnaryExpression" && node.operator === TYPEOF_OPERATOR;

const isAsConst = (node: Node) =>
  node.type === "TSAsExpression" &&
  node.typeAnnotation?.type === "TSTypeReference" &&
  node.typeAnnotation.typeName?.name === CONST_KIND;

/** The other side of an equality or the switch discriminant, when the literal is compared. */
function comparedWith(node: Node, parent: Node): Node | null | undefined {
  if (parent.type === "BinaryExpression" && EQUALITY_OPERATORS.has(parent.operator ?? "")) {
    return parent.left === node ? parent.right : parent.left;
  }
  if (parent.type === "SwitchCase" && parent.test === node) return parent.parent?.discriminant;
  return undefined;
}

function isModuleSpecifier(node: Node, parent: Node): boolean {
  return (
    MODULE_SPECIFIER_PARENTS.has(parent.type) &&
    (parent.source === node || parent.type === "TSExternalModuleReference")
  );
}

function isKey(node: Node, parent: Node): boolean {
  if (KEYED_PARENTS.has(parent.type)) return parent.key === node || parent.id === node;
  if (parent.type === "MemberExpression") return parent.property === node;
  if (SPECIFIER_PARENTS.has(parent.type)) return true;
  return parent.type === "TSEnumMember";
}

/** The name of the function or method a literal is passed to. */
function calleeName(node: Node, parent: Node): unknown {
  if (parent.type !== "CallExpression" || !parent.arguments?.includes(node)) return undefined;
  const callee = parent.callee;
  if (callee?.type === "Identifier") return callee.name;
  return callee?.type === "MemberExpression" && !callee.computed
    ? callee.property?.name
    : undefined;
}

function isPlatformOrTranslation(node: Node, parent: Node): boolean {
  const name = calleeName(node, parent);
  return (
    name === TRANSLATE_FUNCTION || (typeof name === "string" && DOM_VOCABULARY_METHODS.has(name))
  );
}

function isClassAttribute(chain: readonly Node[]): boolean {
  return chain.some(
    (ancestor) => ancestor.type === "SvelteAttribute" && ancestor.key?.name === CLASS_ATTRIBUTE,
  );
}

/** True for the literal data of an exported `const` or of a `const ... as const`. */
function isConstantDefinition(node: Node): boolean {
  let child = node;
  let asConst = false;
  for (let current = node.parent; current; child = current, current = current.parent) {
    if (current.type === "VariableDeclarator") {
      const declaration = current.parent;
      if (current.init !== child || declaration?.kind !== CONST_KIND) return false;
      return asConst || declaration.parent?.type === "ExportNamedDeclaration";
    }
    if (!DATA_CONTAINERS.has(current.type)) return false;
    if (current.type === "Property" && current.value !== child) return false;
    asConst ||= isAsConst(current);
  }
  return false;
}

function isIgnored(node: Node, parent: Node): boolean {
  if (parent.type === "ExpressionStatement" && parent.directive !== undefined) return true;
  if (
    isModuleSpecifier(node, parent) ||
    isKey(node, parent) ||
    isPlatformOrTranslation(node, parent)
  )
    return true;
  const chain = ancestors(node);
  if (chain.some((ancestor) => ancestor.type === "TSLiteralType")) return true;
  return isClassAttribute(chain) || isConstantDefinition(node);
}

/** How the rule treats a literal, or undefined when it is not a string or ignored. */
export function classifyLiteral(node: Node): LiteralUse | undefined {
  const parent = node.parent;
  if (typeof node.value !== "string" || !parent || isIgnored(node, parent)) return undefined;
  const other = comparedWith(node, parent);
  if (other) return isTypeof(other) || node.value === "" ? undefined : "compared";
  return node.value.length >= MIN_SHARED_LENGTH ? "shareable" : undefined;
}

/** A module that imports the test runner is test code (contract suites, rigs), whatever its name. */
export function isTestModule(program: Node): boolean {
  const body = Array.isArray(program.body) ? program.body : [];
  return body.some(
    (statement: Node) =>
      statement.type === "ImportDeclaration" && statement.source?.value === TEST_RUNNER,
  );
}
