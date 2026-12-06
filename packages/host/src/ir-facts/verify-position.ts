import type { DataflowAccount, DataflowResult } from "../dataflow/contract.js";
import { accountFailure, chargeWork } from "../dataflow/index.js";
import type { SourceNodeRef } from "../ids/contract.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { Execution } from "../ir-types/contract.js";
import type { BoundProducerRef, FactsVerificationContext, RelationalArena, SummaryKey } from "./contract.js";
import type { SummaryPosition } from "./initialization-data.js";
import type { Producer } from "./arena-data.js";
import { hasStoreEdge } from "./mir-point.js";
import { summaryKey } from "./summary-key.js";
import { handleTargetAt, ownerKey, producedValuePoint, receivedComputation, receivedValuePoint, returnedHandleAt, validIndex } from "./verify-relations.js";
import { admitExecutionIdentity, admitOwnerIdentity, selectedMirBody } from "./verification.js";
import { executionKey } from "../ir-types/index.js";

export function sameSource(left: SourceNodeRef, right: SourceNodeRef,
  account: DataflowAccount): DataflowResult<boolean> {
  const read = chargeWork(account, 1);
  if (read !== null) return read;
  if (left.kind !== right.kind) return { kind: "complete", value: false };
  if (left.value === right.value) return { kind: "complete", value: true };
  if (!Object.is(left.value.node, right.value.node)) return { kind: "complete", value: false };
  const first = left.kind === "body" ? left.value.body : left.value.owner;
  const second = right.kind === "body" ? right.value.body : right.value.owner;
  const compare = chargeWork(account, first.length + second.length);
  return compare ?? { kind: "complete", value: first === second };
}

export function sameSummary(left: SummaryKey, right: SummaryKey,
  account: DataflowAccount): DataflowResult<boolean> {
  const read = chargeWork(account, 1);
  if (read !== null) return read;
  if (left.kind !== right.kind) return { kind: "complete", value: false };
  if (left.execution === right.execution) return { kind: "complete", value: true };
  const stop = admitOwnerIdentity({ kind: "summary", key: left }, account)
    ?? admitOwnerIdentity({ kind: "summary", key: right }, account);
  return stop === null ? { kind: "complete", value: summaryKey(left) === summaryKey(right) } : stop;
}

export function sameSubject(left: BoundProducerRef, right: BoundProducerRef,
  account: DataflowAccount): DataflowResult<boolean> {
  const stop = admitOwnerIdentity(left.owner, account) ?? admitOwnerIdentity(right.owner, account);
  return stop === null ? { kind: "complete", value: Object.is(left.producer, right.producer)
    && ownerKey(left.owner) === ownerKey(right.owner) } : stop;
}

export function subjectProducer(reference: BoundProducerRef, key: SummaryKey, arena: RelationalArena,
  context: FactsVerificationContext, account: DataflowAccount, completion: { readonly computation: Execution; readonly exit: "return" | "unwind" } | null): DataflowResult<Producer | null> {
  const stop = admitOwnerIdentity(reference.owner, account) ?? admitOwnerIdentity({ kind: "summary", key }, account);
  if (stop !== null) return stop;
  const supplied = ownerKey(reference.owner) === ownerKey({ kind: "summary", key }) ? arena : context.arenaOf(reference.owner);
  const bound = supplied !== null && validIndex(reference.producer, supplied.boundProducers.length)
    ? supplied.boundProducers[reference.producer] : undefined;
  const producer = bound !== undefined && supplied !== null && validIndex(bound.producer, supplied.producers.length)
    ? supplied.producers[bound.producer] : undefined;
  if (bound === undefined || !Object.is(bound.id, reference.producer) || producer === undefined || !Object.is(producer.id, bound.producer))
    return { kind: "complete", value: null };
  if (producer.kind !== "handle-formation" && producer.kind !== "returned-handle") return { kind: "complete", value: producer };
  const execution = reference.owner.kind === "body" ? reference.owner.execution : reference.owner.key.kind === "body" ? reference.owner.key.execution : null;
  if (execution === null || producer.path !== null) return { kind: "complete", value: null };
  const graph = selectedMirBody(execution, context, account);
  if (graph.kind !== "complete" || graph.value === null) return graph.kind === "complete" ? { kind: "complete", value: null } : graph;
  if (producer.kind === "returned-handle") {
    const point = receivedValuePoint(account, producer);
    if (point.kind !== "complete") return point;
    const factory = returnedHandleAt(account, context, graph.value, execution, point.value);
    if (factory.kind !== "complete") return factory;
    if (factory.value === null) return { kind: "complete", value: null };
    if (completion !== null) {
      const source = receivedComputation(account, factory.value, point.value[3], completion.exit);
      if (source.kind !== "complete") return source;
      if (source.value === null) return { kind: "complete", value: null };
      const actual = completion.computation;
      if (actual !== source.value) {
        const paid = admitExecutionIdentity(source.value, account) ?? admitExecutionIdentity(actual, account);
        if (paid !== null) return paid;
        if (executionKey(actual) !== executionKey(source.value)) return { kind: "complete", value: null };
      }
    }
    return { kind: "complete", value: producer };
  }
  const point = producedValuePoint(account, producer);
  if (point.kind !== "complete") return point;
  const target = handleTargetAt(account, context, graph.value, point.value, completion === null ? "held-value"
    : { creator: execution, completion });
  if (target.kind !== "complete") return target;
  return accountFailure(account) ?? { kind: "complete", value: target.value === null ? null : producer };
}

export function resolveSummaryPosition(at: SummaryPosition, key: SummaryKey,
  context: FactsVerificationContext, account: DataflowAccount): DataflowResult<boolean | MirBody> {
  const selected: SummaryKey = at.kind === "body" ? { kind: "body", execution: at.execution }
    : { kind: "declared", execution: at.execution };
  const exact = sameSummary(selected, key, account);
  if (exact.kind !== "complete" || !exact.value) return exact;
  if (at.kind === "declared") {
    const stop = chargeWork(account, 1);
    if (stop !== null) return stop;
    const source = context.declarationSourceOf(at.execution.request.definition);
    if (source === null) return { kind: "complete", value: false };
    const equal = sameSource(source, at.source, account);
    if (equal.kind !== "complete" || !equal.value) return equal;
    const read = chargeWork(account, 1);
    return read === null ? { kind: "complete", value: context.nodeExists(at.source) } : read;
  }
  const selectedBody = selectedMirBody(at.execution, context, account);
  if (selectedBody.kind !== "complete") return selectedBody;
  const stop = chargeWork(account, 1);
  if (stop !== null) return stop;
  const mir = selectedBody.value;
  const block = mir !== null && validIndex(at.point.block, mir.blocks.length) ? mir.blocks[at.point.block] : undefined;
  if (mir === null || block === undefined || !Object.is(block.id, at.point.block)) return { kind: "complete", value: false };
  const valid = at.point.statement !== null ? at.edge === null && validIndex(at.point.statement, block.statements.length)
    && block.statements[at.point.statement] !== undefined : at.edge === null || hasStoreEdge(block.terminator, at.edge);
  return { kind: "complete", value: valid ? mir : false };
}
