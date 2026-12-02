import type { CallArgumentOperation } from "./contract.js";

export const callArgumentOperation: CallArgumentOperation = (selected, invocation, parameter) => {
  const mapping = selected.parameters[parameter];
  const argument = selected.arguments[parameter];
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
            path: [{ kind: "parameter", signature: selected.signature, index: parameter }] },
        }], conclusion: 0 },
      } },
      operands: [from], result: to, execution: { kind: "pure" },
    },
  };
};
