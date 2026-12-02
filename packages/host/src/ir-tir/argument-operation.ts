import type { CallArgumentOperation } from "./contract.js";

export const callArgumentOperation: CallArgumentOperation = (application, invocation, parameter) => {
  const { decision } = application.callee;
  const mapping = decision.parameters[parameter];
  const argument = application.arguments[parameter];
  if (mapping?.kind !== "converted-argument" || argument?.kind !== "provided"
    || mapping.parameter !== parameter || argument.parameter !== parameter) return null;
  const { from, to, kind } = mapping.conversion;
  return {
    permissionScope: null, decision: {
      kind: "selected", operation: { kind: "conversion", from, to, embedding: {
        kind: "conversion", conversion: kind, check: { kind: "none" },
        proof: { steps: [{ rule: kind, premises: [],
          from: { root: { kind: "body", value: { body: invocation.body, node: argument.expression } },
            path: mapping.component === null ? [] : [{ kind: "tuple-element", index: mapping.component }] },
          to: { root: { kind: "body", value: invocation },
            path: [{ kind: "parameter", signature: decision.completion.signature, index: parameter }] },
        }], conclusion: 0 },
      } },
      operands: [from], result: to, execution: { kind: "pure" },
    },
  };
};
