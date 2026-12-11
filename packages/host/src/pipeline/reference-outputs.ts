import type { DataflowAccount, DataflowResult } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork, orderRows } from "../dataflow/index.js";
import type { DefId } from "../ids/contract.js";
import type { SummaryAnswer } from "../ir-facts/contract.js";
import { admitArtifactIdentity } from "../ir-facts/index.js";
import type { HirNode } from "../ir-hir/contract.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { TirBody } from "../ir-tir/contract.js";
import { instanceKey } from "../ir-types/index.js";

export interface NativeReferenceOutputs {
  readonly statics: readonly DefId[];
  readonly inferredResults: ReadonlySet<string>;
}

export function referenceOutputsOf(account: DataflowAccount, lowered: ReadonlyMap<string, MirBody>, typed: Pick<ReadonlyMap<string, TirBody>, "get">,
  summaries: ReadonlyMap<string, SummaryAnswer>, itemOf: (definition: DefId) => HirNode | null): DataflowResult<NativeReferenceOutputs | null> {
  let statics: Set<DefId> | null = null;
  for (const body of lowered.values()) {
    const header = chargeWork(account, 1);
    if (header !== null) return header;
    for (const block of body.blocks) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const call = block.terminator;
      if (call.kind !== "call" || call.callee.kind !== "direct" || call.callee.resolution.activation !== null) continue;
      for (const argument of call.arguments) {
        const admitted = chargeWork(account, 1);
        if (admitted !== null) return admitted;
        if (argument.kind !== "place" || argument.passing !== "byref-writeonly-must-init") continue;
        const place = body.places[argument.place];
        if (place?.base.kind !== "static") continue;
        const definition = place.base.definition;
        const identity = chargeWork(account, 1 + definition.length);
        if (identity !== null) return identity;
        if (statics === null) {
          const create = chargeResultEntries(account, 1);
          if (create !== null) return create;
          statics = new Set<DefId>();
        }
        if (statics.has(definition)) continue;
        const retain = chargeResultEntries(account, 1);
        if (retain !== null) return retain;
        statics.add(definition);
      }
    }
  }
  if (statics === null) return { kind: "complete", value: null };
  const settle = chargeWork(account, statics.size) ?? chargeResultEntries(account, statics.size + 3);
  if (settle !== null) return settle;
  const ordered = orderRows([...statics], (left, right) => chargeWork(account, left.length + right.length)
    ?? (left < right ? -1 : left > right ? 1 : 0), account);
  if (ordered.kind !== "complete") return ordered;
  const inferredResults = new Set<string>();
  for (const { value } of summaries.values()) {
    const header = chargeWork(account, 1);
    if (header !== null) return header;
    if ("kind" in value || value.key.kind !== "body" || !value.returns) continue;
    const result = value.arena.origins[value.result];
    if (result?.includesAbsence !== true) continue;
    for (const reference of result.producers) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const bound = value.arena.boundProducers[reference];
      const origin = bound === undefined ? undefined : value.arena.producers[bound.producer];
      if (origin?.kind !== "cell-content" || origin.phase !== "entry" || origin.path !== null) continue;
      const cell = value.arena.cells[origin.cell]?.role;
      if (cell?.kind !== "static") continue;
      const identity = chargeWork(account, 1 + cell.declaration.definition.length);
      if (identity !== null) return identity;
      if (!statics.has(cell.declaration.definition)) continue;
      const { instance } = value.key.execution;
      const key = chargeWork(account, 2 + instance.body.length) ?? admitArtifactIdentity(instance.bindings, account);
      if (key !== null) return key;
      const selected = instanceKey(instance);
      if (inferredResults.has(selected)) break;
      const body = typed.get(selected);
      if (body === undefined || body.asynchronous || body.generator) break;
      const readSource = chargeWork(account, 3 + body.owner.length);
      if (readSource !== null) return readSource;
      const item = itemOf(body.owner);
      if (item?.kind !== "FunctionDeclaration" || item.tsonic.body !== instance.body || item.type !== null || item.fullSignature !== null) break;
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return keep;
      inferredResults.add(selected);
      break;
    }
  }
  return { kind: "complete", value: { statics: ordered.value, inferredResults } };
}
