import type { DataflowAccount, DataflowStop } from "../dataflow/contract.js";
import { chargeWork } from "../dataflow/index.js";
import type { BodyId } from "../ids/contract.js";
import type { HandleCompletionWitness, ReachedSuspensionWitness, Summary, SuspensionFact } from "./contract.js";
import { sameSummary } from "./verify-position.js";

const continuationRoles: readonly ("resume" | "return" | "unwind")[] = ["resume", "return", "unwind"];

export function matchesHandleCompletions(account: DataflowAccount, summary: Summary, witnesses: readonly HandleCompletionWitness[],
  first: number, count: number): boolean | DataflowStop {
  const header = chargeWork(account, 3);
  if (header !== null) return header;
  const table = summary.initialization;
  if (count !== witnesses.length * 2) return false;
  if (count === 0) return first === -1;
  if (first < 0 || first + count > table.points.length) return false;
  const rows = table.rows;
  let lower = 0, upper = rows.length;
  while (lower < upper) {
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const middle = lower + Math.floor((upper - lower) / 2);
    const row = rows[middle];
    if (row === undefined) return false;
    if (row.point < first) lower = middle + 1;
    else upper = middle;
  }
  let position = lower, ordinal = first;
  for (let index = 0; index < witnesses.length; index++) {
    const read = chargeWork(account, 8);
    if (read !== null) return read;
    const source = witnesses[index];
    if (source === undefined) return false;
    const subject = source.producer;
    const bound = summary.arena.boundProducers[subject];
    const formed = bound === undefined ? undefined : summary.arena.producers[bound.producer];
    if (bound?.id !== subject || bound.context !== source.context || formed?.kind !== "handle-formation" && formed?.kind !== "returned-handle"
      || formed.at.node !== source.node || formed.block !== source.block) return false;
    const receipt = chargeWork(account, 1);
    if (receipt !== null) return receipt;
    const deferred = source.deferred;
    if (deferred.length > table.points.length - ordinal - 2) return false;
    let previous = -1;
    for (let need = 0; need < deferred.length; need++, ordinal++) {
      const step = chargeWork(account, 6);
      if (step !== null) return step;
      const point = table.points[ordinal];
      const earned = deferred[need];
      if (earned === undefined || point?.kind !== "drive-field-need" && point?.kind !== "drive-cell-need"
        || point.handle.producer !== subject || point.row <= previous || point.row !== earned.row) return false;
      previous = point.row;
      const row = rows[position++];
      if (row?.point !== ordinal || row.cell !== null || row.condition !== 0) return false;
      if (earned.kind === "cell") {
        if (point.kind !== "drive-cell-need" || point.cell !== earned.cell) return false;
        for (let index = 0; index < earned.credited.length; index++) {
          const check = chargeWork(account, 4);
          if (check !== null) return check;
          const credit = rows[position++];
          if (credit?.point !== ordinal || credit.cell !== earned.credited[index] || credit.condition !== 1) return false;
        }
      } else if (point.kind !== "drive-field-need") return false;
    }
    for (let arm = 0; arm < 2; arm++, ordinal++) {
      const step = chargeWork(account, 8);
      if (step !== null) return step;
      const point = table.points[ordinal];
      if (point?.kind !== "completed" || point.exit !== (arm === 0 ? "return" : "unwind")) return false;
      const handle = point.handle;
      if (handle.producer !== subject || handle.owner.kind !== "summary") return false;
      const qualified = sameSummary(handle.owner.key, summary.key, account);
      if (qualified.kind !== "complete") return qualified;
      if (!qualified.value) return false;
      const base = rows[position++];
      if (base?.point !== ordinal || base.cell !== null || base.condition !== 0) return false;
      const credited = arm === 0 ? source.returned : source.unwound;
      for (let cell = 0; cell < credited.length; cell++) {
        const debit = chargeWork(account, 5);
        if (debit !== null) return debit;
        const row = rows[position++];
        if (row?.point !== ordinal || row.cell === null || row.condition !== 1
          || table.cells[row.cell] !== credited[cell]) return false;
      }
    }
  }
  return ordinal === table.points.length && position === rows.length;
}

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
