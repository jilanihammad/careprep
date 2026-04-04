/**
 * ESLint rule: prohibit $queryRaw / $queryRawUnsafe / $executeRaw on PHI tables.
 * PHI tables (Patient) must go through the Prisma extension for encryption.
 *
 * NOTE: This is a plain-JS rule object. TypeScript ESLint rules use estree
 * node types that are difficult to type precisely, so we use 'unknown' casts
 * and runtime checks instead.
 */
const PHI_TABLES = ["patient", "Patient"];

const RAW_METHODS = new Set(["$queryRaw", "$queryRawUnsafe", "$executeRaw", "$executeRawUnsafe"]);

interface RuleModule {
  meta: {
    type: string;
    docs: { description: string };
    messages: Record<string, string>;
    schema: never[];
  };
  create(context: {
    report(descriptor: { node: unknown; messageId: string; data: Record<string, string> }): void;
  }): Record<string, (node: unknown) => void>;
}

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Prohibit $queryRaw on PHI tables (Patient)",
    },
    messages: {
      noQueryRawPhi:
        "Do not use $queryRaw/$executeRaw on PHI tables ({{table}}). Use Prisma client with PHI encryption extension instead.",
    },
    schema: [],
  },
  create(context) {
    return {
      TaggedTemplateExpression(node: unknown) {
        const n = node as {
          tag?: { property?: { name?: string } };
          quasi?: { quasis?: Array<{ value?: { raw?: string } }> };
        };

        const methodName = n.tag?.property?.name;
        if (!methodName || !RAW_METHODS.has(methodName)) return;

        const quasis = n.quasi?.quasis;
        if (!quasis) return;

        const rawSql = quasis.map((q) => q.value?.raw ?? "").join("");
        for (const table of PHI_TABLES) {
          if (rawSql.toLowerCase().includes(table.toLowerCase())) {
            context.report({ node, messageId: "noQueryRawPhi", data: { table } });
            break;
          }
        }
      },

      CallExpression(node: unknown) {
        const n = node as {
          callee?: { property?: { name?: string } };
          arguments?: Array<{ type?: string; value?: unknown }>;
        };

        const methodName = n.callee?.property?.name;
        if (!methodName || !RAW_METHODS.has(methodName)) return;

        const args = n.arguments;
        if (!args) return;

        for (const arg of args) {
          if (arg.type === "Literal" && typeof arg.value === "string") {
            for (const table of PHI_TABLES) {
              if (arg.value.toLowerCase().includes(table.toLowerCase())) {
                context.report({ node, messageId: "noQueryRawPhi", data: { table } });
                return;
              }
            }
          }
        }
      },
    };
  },
};

export default rule;
