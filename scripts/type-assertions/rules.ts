// ESLint rules that keep type assertions honest; the why is in docs/dev/LINT_RULES.md.
const LINT_RULES_DOC = "docs/dev/LINT_RULES.md";
const CAST_REASON = /^\s*cast:\s*\S/;

type Position = { line: number };
type Node = {
  type: string;
  parent?: Node;
  loc: { start: Position; end: Position };
  expression?: Node;
  typeAnnotation?: Node & { typeName?: { name?: string } };
};
type SourceCode = { getAllComments(): { type: string; value: string; loc: { start: Position } }[] };
type Context = {
  sourceCode: SourceCode;
  report(descriptor: { node: Node; message: string }): void;
};

function message(problem: string, fix: string, anchor: string): string {
  return `${problem}; use ${fix} instead. See ${LINT_RULES_DOC}#${anchor}`;
}

const isAs = (node: Node | undefined): node is Node => node?.type === "TSAsExpression";
const isConst = (node: Node) =>
  node.typeAnnotation?.type === "TSTypeReference" && node.typeAnnotation.typeName?.name === "const";

const noDoubleCast = {
  meta: { type: "problem" as const, schema: [] },
  create(context: Context) {
    return {
      TSAsExpression(node: Node) {
        if (!isAs(node.expression)) return;
        context.report({
          node,
          message: message(
            "A chained type assertion (`as unknown as T`, `as any as T`) hides a wrong type from the compiler",
            "a type guard, a parser that checks the value, or a typed fake",
            "no-double-cast",
          ),
        });
      },
    };
  },
};

const castNeedsReason = {
  meta: { type: "suggestion" as const, schema: [] },
  create(context: Context) {
    const reasonLines = new Set(
      context.sourceCode
        .getAllComments()
        .filter((comment) => comment.type === "Line" && CAST_REASON.test(comment.value))
        .map((comment) => comment.loc.start.line),
    );
    return {
      TSAsExpression(node: Node) {
        if (isConst(node) || isAs(node.expression) || isAs(node.parent)) return;
        if (reasonLines.has(node.loc.end.line)) return;
        context.report({
          node,
          message: message(
            "A type assertion without a stated reason",
            "a type guard or a typed value, or end the line with `// cast: <reason>`",
            "cast-needs-reason",
          ),
        });
      },
    };
  },
};

export const typeAssertionPlugin = {
  rules: { "no-double-cast": noDoubleCast, "cast-needs-reason": castNeedsReason },
};

const SOURCE_FILES = ["**/*.ts", "**/*.svelte"];
const TEST_FILES = ["**/*.test.ts", "**/testing/**", "e2e/**"];

export const typeAssertionConfig = [
  {
    files: SOURCE_FILES,
    plugins: { glissando: typeAssertionPlugin },
    rules: { "glissando/no-double-cast": "error" },
  },
  {
    files: SOURCE_FILES,
    ignores: TEST_FILES,
    plugins: { glissando: typeAssertionPlugin },
    rules: { "glissando/cast-needs-reason": "error" },
  },
] as const;
