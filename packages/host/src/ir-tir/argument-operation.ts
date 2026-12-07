import type { CallArgumentOperation, TupleArrayElementOperation } from "./contract.js";
import { scalarEmbeddingOf } from "../ir-infer/index.js";

export const callArgumentOperation: CallArgumentOperation = (selected, invocation, parameter) => {
  const mapping = selected.parameters[parameter];
  const argument = selected.arguments[parameter];
  if (mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument" || argument?.kind !== "provided"
    || mapping.parameter !== parameter || argument.parameter !== parameter) return null;
  if (mapping.kind === "sum-argument") return { permissionScope: null, decision: {
    kind: "selected", operation: { kind: "native-sum-injection", parameter, injection: mapping.injection },
    operands: [mapping.injection.from], result: mapping.injection.to, execution: { kind: "pure" },
  } };
  const { from, to, kind } = mapping.conversion;
  return {
    permissionScope: null, decision: {
      kind: "selected", operation: { kind: "conversion", from, to, embedding: scalarEmbeddingOf(kind,
        { root: { kind: "body", value: { body: invocation.body, node: argument.expression } },
          path: mapping.component === null ? [] : [{ kind: "tuple-element", index: mapping.component }] },
        { root: { kind: "body", value: invocation }, path: [{ kind: "parameter", signature: selected.signature, index: parameter }] }) },
      operands: [from], result: to, execution: { kind: "pure" },
    },
  };
};

export const tupleArrayElementOperation: TupleArrayElementOperation = (part, from, to) => {
  if (part.kind !== "element" || part.component === null || part.embedding.kind !== "conversion"
    || part.embedding.check.kind !== "none" || from === to) return null;
  return { permissionScope: null, decision: { kind: "selected", operation: { kind: "conversion", from, to, embedding: part.embedding },
    operands: [from], result: to, execution: { kind: "pure" } } };
};
