import type { Rule } from "eslint";

const LINT_RULES_DOC = "docs/dev/LINT_RULES.md";
const RULE_NAME = "no-unknown-in-exported-signature";
const BOUNDARY_NAME =
  /^(parse|validate|decode|read|check|is|assert)[A-Z0-9_]|^(parse|validate|decode|read|check|is|assert)$/;
const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

type Node = { type: string; [key: string]: unknown };
type FunctionNode = Node & {
  id?: { name: string } | null;
  params: Node[];
  returnType?: Node;
  loc: NonNullable<Rule.Node["loc"]>;
};

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "type" in value && typeof value.type === "string";

function containsUnknown(node: unknown): boolean {
  if (!isNode(node)) return false;
  if (node.type === "TSUnknownKeyword") return true;
  // Type guards and assertion functions take `unknown` by design.
  if (node.type === "TSTypePredicate") return false;
  return Object.entries(node).some(
    ([key, child]) =>
      key !== "parent" &&
      (Array.isArray(child) ? child.some(containsUnknown) : containsUnknown(child)),
  );
}

function exportedFunctions(node: { type: string }): { name: string; fn: FunctionNode }[] {
  const { declaration } = node as { declaration?: Node | null }; // cast: untyped ESTree node
  if (!declaration) return [];
  if (FUNCTION_TYPES.has(declaration.type)) {
    const fn = declaration as FunctionNode; // cast: untyped ESTree node
    return [{ name: fn.id?.name ?? "", fn }];
  }
  if (declaration.type !== "VariableDeclaration") return [];
  const declarators = declaration.declarations as Node[]; // cast: untyped ESTree node
  return declarators.flatMap((declarator) => {
    const init = declarator.init as Node | null; // cast: untyped ESTree node
    const id = declarator.id as { name?: string }; // cast: untyped ESTree node
    if (!init || !FUNCTION_TYPES.has(init.type)) return [];
    return [{ name: id.name ?? "", fn: init as FunctionNode }]; // cast: untyped ESTree node
  });
}

export const noUnknownInExportedSignature: Rule.RuleModule = {
  meta: { type: "suggestion", schema: [] },
  create(context) {
    function check(node: { type: string }) {
      for (const { name, fn } of exportedFunctions(node)) {
        const unknownParam = fn.params.some(containsUnknown);
        const unknownReturn = containsUnknown(fn.returnType);
        if (!unknownReturn && (!unknownParam || BOUNDARY_NAME.test(name))) continue;
        context.report({
          loc: fn.loc,
          message: `\`unknown\` in the signature of an exported function pushes type checks onto every caller; use a concrete type, a generic, or a parse function at the boundary instead. See ${LINT_RULES_DOC}#${RULE_NAME}`,
        });
      }
    }
    return { ExportNamedDeclaration: check, ExportDefaultDeclaration: check };
  },
};

export const unknownSignaturePlugin = { rules: { [RULE_NAME]: noUnknownInExportedSignature } };

export const UNKNOWN_SIGNATURE_RULE_ID = `glissando-signatures/${RULE_NAME}`;

export const unknownSignatureConfig = [
  {
    files: ["src/**/*.ts", "src/**/*.svelte", "server/**/*.ts"],
    ignores: ["**/*.test.ts", "**/testing/**"],
    plugins: { "glissando-signatures": unknownSignaturePlugin },
    rules: { [UNKNOWN_SIGNATURE_RULE_ID]: "warn" as const },
  },
];
