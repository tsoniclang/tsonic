import type { DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import { requirePresent } from "../../diag/index.js";
import type { BoundProducerId, LocalId, OriginsId } from "../../ids/contract.js";
import type { AppliedSubject, AppliedSummary, CaptureLocation, EscapeTarget, MirPoint, RelationalArena, SummaryRetention } from "../../ir-facts/contract.js";
import { admitSummaryIdentity, escapeTargetKey, summaryPositionKey } from "../../ir-facts/index.js";
import type { MirSite, MirTerminator } from "../../ir-mir/contract.js";
import type { Execution } from "../../ir-types/contract.js";
import type { BodyRoundDeps, BodyRoundInput } from "./contract.js";
import { completionOriginAt } from "./created-results.js";
import type { CallCaptureTransport } from "./calls.js";
import type { ReadCallBoundary } from "./created-results.js";
import { bodyFrontier, readLocal } from "./places.js";
import { orderedRows } from "./source.js";

export interface ValueRetention {
  readonly key: string;
  readonly targetKey: string;
  readonly value: SummaryRetention;
}

export function retainValue(deps: BodyRoundDeps, execution: Execution, site: MirSite, point: MirPoint,
  target: EscapeTarget, origins: OriginsId, arena: RelationalArena,
  retention: ValueRetention[], copiedEntries: ReadonlySet<BoundProducerId> | null): DataflowStop | null {
  const { account } = deps;
  const read = chargeWork(account, 1);
  if (read !== null) return read;
  const value = requirePresent(arena.origins[origins], { owner: "analyses/body", query: null, origin: site.origin,
    message: "An actual retained value retains its bound Origins." });
  if (value.producers.length === 0) return null;
  let at: SummaryRetention["at"] | null = null;
  let targetKey = "";
  let key = "";
  for (const source of value.producers) {
    if (copiedEntries !== null) {
      const classification = chargeWork(account, 1);
      if (classification !== null) return classification;
      if (copiedEntries.has(source)) continue;
    }
    if (at === null) {
      const identity = admitSummaryIdentity({ kind: "body", execution }, account)
        ?? chargeWork(account, 4) ?? chargeResultEntries(account, 2);
      if (identity !== null) return identity;
      const targetIdentity = escapeTargetKey(target, account);
      if (targetIdentity.kind !== "complete") return targetIdentity;
      targetKey = targetIdentity.value;
      at = { kind: "body", execution, point, edge: null };
      key = summaryPositionKey(at);
    }
    const row = chargeWork(account, 1) ?? chargeResultEntries(account, 3);
    if (row !== null) return row;
    retention.push({ key, targetKey, value: { source, at, into: target } });
  }
  return null;
}

export function retainCallCaptures(deps: BodyRoundDeps, input: BodyRoundInput,
  operation: Extract<MirTerminator, { readonly kind: "call" }>, point: MirPoint, applied: AppliedSummary,
  captures: readonly CallCaptureTransport[], captured: ReadonlyMap<number, CaptureLocation>, arena: RelationalArena,
  retention: ValueRetention[], copiedEntries: ReadonlySet<BoundProducerId> | null,
  readBoundary: ReadCallBoundary, retainCompleted: (subject: AppliedSubject) => OriginsId | DataflowStop | null): DataflowStop | null {
  const prior = accountFailure(deps.account);
  if (prior !== null) return prior;
  for (const row of applied.retention) {
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    if (operation.callee.kind === "body" && operation.callee.completion === "join" && row.into.kind === "suspension") {
      if (row.value.kind === "callee") continue;
      const value = row.value.value;
      if (value.owner.kind !== "body" || value.owner.execution !== input.execution)
        return bodyFrontier("A joined suspension retains its actual caller value.");
      const paid = chargeResultEntries(deps.account, 3);
      if (paid !== null) return paid;
      const target: EscapeTarget = { kind: "suspension", at: { kind: "node", node: { kind: "body", value: operation.tir } } };
      const retained = retainValue(deps, input.execution, operation, point, target, value.origins, arena, retention, copiedEntries);
      if (retained !== null) return retained;
      continue;
    }
    if (row.into.kind === "external") {
      let retained: OriginsId | null;
      if (row.value.kind === "callee") {
        const qualify = chargeWork(deps.account, 6);
        if (qualify !== null) return qualify;
        const value = row.value.value;
        const key = applied.source.key;
        const bound = applied.source.arena.boundProducers[value.producer.producer];
        const original = bound === undefined ? undefined : applied.source.arena.producers[bound.producer];
        if (key.kind !== "body" || value.producer.owner.kind !== "summary" || value.producer.owner.key !== key
          || value.at.execution !== input.execution || value.at.point.block !== point.block || value.at.point.statement !== point.statement
          || row.source.source !== bound?.id)
          return bodyFrontier("An externally retained callee value belongs to its actual applied summary and call point.");
        const body = key.execution.instance.body;
        const allocated = original?.kind === "allocation" && original.path === null && original.at.kind === "node"
          && original.at.node.kind === "body" && original.at.node.value.body === body;
        const origin = completionOriginAt(body, original);
        if (allocated || origin === "immutable-call-result") retained = null;
        else {
          const completed = origin === "created-call-result" ? retainCompleted(row.value) : null;
          if (completed === null) return bodyFrontier("An externally retained callee value needs its actual allocation, immutable producer or created completion.");
          if (typeof completed !== "number") return completed;
          retained = completed;
        }
      } else {
        if (row.value.value.owner.kind !== "body" || row.value.value.owner.execution !== input.execution)
          return bodyFrontier("An external retain requires the actual caller value it transports.");
        retained = row.value.value.origins;
      }
      const reserve = chargeResultEntries(deps.account, 3);
      if (reserve !== null) return reserve;
      const boundary = readBoundary({ owner: { kind: "summary", key: applied.source.key }, boundary: row.into.boundary });
      if (typeof boundary !== "number") return boundary;
      if (retained === null) continue;
      const stopped = retainValue(deps, input.execution, operation, point, { kind: "external", boundary }, retained,
        arena, retention, copiedEntries);
      if (stopped !== null) return stopped;
      continue;
    }
    if (row.into.kind !== "capture" || row.into.path !== null) continue;
    const capture = captures[row.into.index];
    if (capture?.kind !== "location")
      return bodyFrontier("BodyAnalysis requires the actual immediate capture target and value binding of this retained store.");
    const local: LocalId = readLocal(input.mir, { kind: "place", place: capture.place });
    const incoming = captured.get(local);
    if (incoming === undefined) continue;
    const origins = retainCompleted(row.value);
    if (origins === null) return bodyFrontier("A retained capture write requires its actual applied value.");
    if (typeof origins !== "number") return origins;
    const target = chargeResultEntries(deps.account, 1);
    if (target !== null) return target;
    const retained = retainValue(deps, input.execution, operation, point, { kind: "capture", index: incoming.index, path: null },
      origins, arena, retention, copiedEntries);
    if (retained !== null) return retained;
  }
  return null;
}

export function collectRetainedValues(deps: BodyRoundDeps, retention: readonly ValueRetention[]): DataflowResult<readonly SummaryRetention[]> {
  const { account } = deps;
  const text = (left: string, right: string): number => {
    if (chargeWork(account, Math.min(left.length, right.length)) !== null) return 0;
    return left < right ? -1 : left > right ? 1 : 0;
  };
  const compareRetention = (left: ValueRetention, right: ValueRetention): number =>
    left.value.source - right.value.source || text(left.key, right.key) || text(left.targetKey, right.targetKey);
  const orderedRetention = orderedRows(retention, compareRetention, account);
  if (orderedRetention.kind !== "complete") return orderedRetention;
  const setup = chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const retentionRows: SummaryRetention[] = [];
  let previousRetention: ValueRetention | null = null;
  for (const row of orderedRetention.value) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const same = previousRetention !== null && compareRetention(previousRetention, row) === 0;
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    if (!same) {
      const growth = chargeResultEntries(account, 1);
      if (growth !== null) return growth;
      retentionRows.push(row.value);
      previousRetention = row;
    }
  }
  return { kind: "complete", value: retentionRows };
}
