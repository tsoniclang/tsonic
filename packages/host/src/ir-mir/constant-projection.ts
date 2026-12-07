import type { InvariantFailure } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { ConstId } from "../ids/contract.js";
import { constId } from "../ids/index.js";
import type { ProjectMirConstantOrdinals } from "./contract.js";

const invariant = (message: string): InvariantFailure => ({ owner: "ir-mir", query: null, origin: null, message });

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
