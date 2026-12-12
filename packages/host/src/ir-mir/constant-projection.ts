import type { InvariantFailure } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { ConstId, KeyData } from "../ids/contract.js";
import { constId, encodeKey } from "../ids/index.js";
import type { ArtifactBindings, LiteralValue } from "../ir-types/contract.js";
import { artifactBindingsData, constantReferenceKey } from "../ir-types/index.js";
import type { ConstantKeyOfMir, MirConstantValue, ProjectMirConstantOrdinals } from "./contract.js";

const invariant = (message: string): InvariantFailure => ({ owner: "ir-mir", query: null, origin: null, message });

function bindingsPresent(bindings: ArtifactBindings): boolean {
  if (bindings.kind === "parametric") return true;
  const vector = bindings.bindings;
  for (const rows of [vector.classBindings, vector.methodBindings, vector.capturedBindings, vector.selfBindings])
    for (const row of rows) if (row === undefined) return false;
  return true;
}

function literalKey(value: LiteralValue): KeyData {
  switch (value.kind) {
    case "number": return { kind: "record", fields: [["kind", value.kind], ["token", value.token],
      ["value", { kind: "record", fields: [["numerator", value.value.numerator], ["denominator", value.value.denominator],
        ["negativeZero", value.value.negativeZero]] }]] };
    case "bigint": return { kind: "record", fields: [["kind", value.kind], ["token", value.token], ["value", value.value]] };
    case "string": case "boolean": return { kind: "record", fields: [["kind", value.kind], ["value", value.value]] };
    case "absence": return { kind: "record", fields: [["kind", value.kind]] };
    case "unique-symbol": return { kind: "record", fields: [["kind", value.kind], ["declaration", value.declaration]] };
  }
}

export const constantKey: ConstantKeyOfMir = (type, value) => {
  const selected = constantValueKey(value);
  return selected === null ? null : encodeKey([type, selected]);
};

function constantValueKey(value: MirConstantValue): KeyData | null {
  switch (value.kind) {
    case "literal": return { kind: "record", fields: [["kind", value.kind], ["value", literalKey(value.value)]] };
    case "number-constant": return { kind: "record", fields: [["kind", value.kind], ["constant", value.constant]] };
    case "native-default": return { kind: "record", fields: [["kind", value.kind]] };
    case "definition": case "metadata": {
      return !bindingsPresent(value.bindings) ? null : { kind: "record", fields: [["kind", value.kind],
        ["definition", value.definition], ["bindings", artifactBindingsData(value.bindings)]] };
    }
    case "observation": return { kind: "record", fields: [["kind", value.kind], ["at", { kind: "record", fields: [["body", value.at.body], ["node", value.at.node]] }]] };
    case "constant": {
      const { reference } = value;
      const bindings = reference.context === "enum-member" ? reference.bindings : reference.initializer.bindings;
      return !bindingsPresent(bindings) ? null : { kind: "record", fields: [["kind", value.kind],
        ["reference", constantReferenceKey(value.reference)]] };
    }
  }
}

export const projectMirConstantOrdinals: ProjectMirConstantOrdinals = (order, ops, missing) => {
  const ordered = order((left, right) => {
    const stop = ops.work(left.key.length) ?? ops.work(right.key.length);
    return stop === null ? { kind: "copied", value: left.key < right.key ? -1 : left.key > right.key ? 1 : 0 } : stop;
  });
  if (ordered.kind === "refused") return ordered;
  return ops.record(2, () => ops.record(0, () => {
    const ids = new Map<ConstId, ConstId>();
    const constants = ops.rows(ordered.value, (read, position) => ops.record(3, () => ops.record(0, () => {
      const current = read();
      const id = constId(position);
      if (ids.has(current.id)) return throwInvariant(invariant("A constant ordinal is published more than once."));
      ids.set(current.id, id);
      return { kind: "copied", value: { id, type: current.type, value: current.value } };
    })));
    if (constants.kind === "refused") return constants;
    return { kind: "copied", value: { constants: constants.value, constantOf: prior => {
      const selected = ids.get(prior);
      return selected === undefined ? throwInvariant(missing()) : selected;
    } } };
  }));
};
