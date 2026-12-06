import type { DataflowAccount, DataflowStop } from "../dataflow/contract.js";
import { chargeWork } from "../dataflow/index.js";
import type { BodyId } from "../ids/contract.js";
import type { ReachedSuspensionWitness, SuspensionFact } from "./contract.js";

const continuationRoles: readonly ("resume" | "return" | "unwind")[] = ["resume", "return", "unwind"];

export function matchesSuspensionWitness(account: DataflowAccount, body: BodyId, fact: SuspensionFact,
  witnesses: readonly ReachedSuspensionWitness[], position: number): boolean | DataflowStop {
  const read = chargeWork(account, 3);
  if (read !== null) return read;
  const witness = witnesses[position];
  if (witness === undefined || fact.block !== witness.block) return false;
  const node = witness.node;
  if (fact.node !== node) return false;
  const actualValues = fact.values, stableValues = witness.values;
  const length = stableValues.length;
  if (actualValues.length !== length) return false;
  for (let index = 0; index < length; index++) {
    const step = chargeWork(account, 4);
    if (step !== null) return step;
    const value = actualValues[index], original = stableValues[index];
    if (value === undefined || original === undefined || value.local !== original.local || value.origins !== original.origins) return false;
    const roles = value.continuations;
    const { onResume, onReturn, onUnwind } = original;
    if (roles.length !== Number(onResume) + Number(onReturn) + Number(onUnwind)) return false;
    let ordinal = 0;
    for (const role of continuationRoles) {
      if (!(role === "resume" ? onResume : role === "return" ? onReturn : onUnwind)) continue;
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      if (roles[ordinal++] !== role) return false;
    }
    const retention = value.retention, retained = original.retained;
    const count = retained.length;
    if (retention.length !== count) return false;
    for (let source = 0; source < count; source++) {
      const check = chargeWork(account, 4);
      if (check !== null) return check;
      const row = retention[source];
      if (row === undefined || row.source !== retained[source]) return false;
      const target = row.into;
      if (target.kind !== "suspension" || target.at.kind !== "node" || target.at.node.kind !== "body") return false;
      const site = target.at.node.value;
      const key = chargeWork(account, body.length + site.body.length);
      if (key !== null) return key;
      if (site.body !== body || site.node !== node) return false;
    }
  }
  return true;
}
