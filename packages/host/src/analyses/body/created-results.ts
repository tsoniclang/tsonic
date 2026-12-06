import type { DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BodyId, BoundProducerId, DefId, OriginsId, PlaceId, ValueContextId } from "../../ids/contract.js";
import { decodeBodyId } from "../../ids/index.js";
import type { AppliedOriginsValue, AppliedProducerValue, AppliedSummary, BoundProducer, CallResultOrigin, CaptureBinding, MirPoint, Producer, RelationalArena, Summary, ValueArgument, ValueContext } from "../../ir-facts/contract.js";
import type { MirTerminator } from "../../ir-mir/contract.js";
import type { BindingVector } from "../../ir-types/contract.js";
import type { BodyRoundDeps } from "./contract.js";
import { bodyFrontier } from "./places.js";

type Call = Extract<MirTerminator, { readonly kind: "call" }>;
type Completion = CallResultOrigin["exit"];

export interface ProjectedBinding {
  readonly producer: BoundProducerId;
  readonly projected: ReadonlyMap<number, number> | null;
}

export interface ProjectedReceiverCall extends ProjectedBinding {
  readonly summary: Summary;
  readonly receiver: PlaceId;
}

interface CreatedCompletionSource<Exit extends Completion> {
  readonly exit: Exit;
  readonly summary: Summary;
  readonly origins: ReadonlySet<BoundProducerId>;
  readonly declaration: DefId;
  readonly bindings: BindingVector;
  readonly presentCreated: boolean;
  readonly origin: "created-call-result" | "immutable-call-result";
}

export interface CreatedCompletion<Exit extends Completion> extends CreatedCompletionSource<Exit> {
  readonly producer: BoundProducerId;
  readonly retainsCells: boolean;
  projected: Map<number, number> | null;
}

export type CreatedReturn = CreatedCompletion<"return">;

export type CreatedReturns = ReadonlyMap<BlockId, CreatedReturn>;

export interface ReceivedHandle {
  readonly producer: BoundProducerId;
  readonly context: ValueContextId;
  readonly saved: ValueContextId;
}

export interface ReceivedHandles {
  readonly summary: Summary;
  readonly subjects: ReadonlyMap<BoundProducerId, ReceivedHandle>;
}

export function receiveHandleSubjects(deps: BodyRoundDeps, summary: Summary,
  receive: (source: BoundProducer) => ReceivedHandle | DataflowStop): DataflowResult<ReceivedHandles | null> {
  const read = chargeWork(deps.account, 4);
  if (read !== null) return read;
  if (!summary.returns || summary.key.kind !== "body") return { kind: "complete", value: null };
  const origins = summary.arena.origins[summary.result];
  if (origins?.id !== summary.result) return bodyFrontier("A returning factory retains its actual result Origins.");
  const alternatives = origins.producers;
  let subjects: Map<BoundProducerId, ReceivedHandle> | null = null;
  for (let index = 0; index < alternatives.length; index++) {
    const paid = chargeWork(deps.account, 4);
    if (paid !== null) return paid;
    const identity = alternatives[index];
    const bound = identity === undefined ? undefined : summary.arena.boundProducers[identity];
    if (bound === undefined || bound.id !== identity) return bodyFrontier("A factory result retains each of its actual bound subjects.");
    const value = summary.arena.producers[bound.producer];
    if (value?.kind !== "handle-formation" && value?.kind !== "returned-handle") continue;
    if (value.path !== null || value.id !== bound.producer || value.at.body !== summary.key.execution.instance.body)
      return bodyFrontier("A returned handle belongs to its selected factory's execution.");
    const keep = chargeResultEntries(deps.account, subjects === null ? 3 : 1);
    if (keep !== null) return keep;
    const received = receive(bound);
    if ("kind" in received) return received;
    (subjects ??= new Map()).set(bound.id, received);
  }
  return { kind: "complete", value: subjects === null ? null : { summary, subjects } };
}

export function receiveHandleContexts(deps: BodyRoundDeps, received: ReceivedHandles, applied: AppliedSummary,
  arena: RelationalArena, contexts: ValueContext[], admitReferences: (count: number) => DataflowStop | null,
  originsOf: (value: AppliedOriginsValue) => OriginsId | DataflowStop): DataflowStop | null {
  if (received.summary !== applied.source) return bodyFrontier("A received handle requires the actual selected factory application.");
  for (const handle of received.subjects.values()) {
    const read = chargeWork(deps.account, 4) ?? chargeResultEntries(deps.account, 3);
    if (read !== null) return read;
    const saved = applied.contexts[handle.saved];
    if (saved === undefined) return bodyFrontier("A returned handle retains its applied formation context.");
    const incoming = saved.receiver;
    const arguments_ = saved.arguments;
    const captured = saved.captures;
    const capacity = admitReferences(arguments_.length + (incoming === null ? 0 : 1));
    if (capacity !== null) return capacity;
    const receiver = incoming === null ? null : originsOf(incoming);
    if (receiver !== null && typeof receiver !== "number") return receiver;
    const args: ValueArgument[] = [];
    const captures: CaptureBinding[] = [];
    for (let index = 0; index < arguments_.length; index++) {
      const next = chargeWork(deps.account, 2) ?? chargeResultEntries(deps.account, 2);
      if (next !== null) return next;
      const argument = arguments_[index];
      if (argument === undefined) return bodyFrontier("A returned handle retains each evaluated formation argument.");
      if (argument.kind === "omitted") args.push(argument);
      else {
        const origins = originsOf(argument.origins);
        if (typeof origins !== "number") return origins;
        args.push({ kind: "provided", origins });
      }
    }
    for (let index = 0; index < captured.length; index++) {
      const next = chargeWork(deps.account, 4) ?? chargeResultEntries(deps.account, 2);
      if (next !== null) return next;
      const capture = captured[index];
      if (capture?.index !== index) return bodyFrontier("A returned handle retains its actual captured slots.");
      const room = admitReferences("origins" in capture ? 1 : 2);
      if (room !== null) return room;
      if ("origins" in capture) {
        const origins = originsOf(capture.origins);
        if (typeof origins !== "number") return origins;
        captures.push({ index, origins });
      } else {
        const location = capture.location;
        const target = capture.cell.same;
        const row = location.kind === "caller" ? arena.origins[location.value.origins] : null;
        const subject = row?.producers[0];
        if (target === null || row?.kind !== "complete" || row.includesAbsence || row.producers.length !== 1 || subject === undefined)
          return bodyFrontier("A returned handle location capture retains its actual unique caller location and cell.");
        captures.push({ index, location: subject, cell: target.cell });
      }
    }
    contexts[handle.context] = { id: handle.context, receiver, arguments: args, captures };
  }
  return null;
}

export type ReadImmutableCompletion = (call: Call, point: MirPoint, summary: Summary, exit: Completion) =>
  DataflowResult<CreatedCompletion<Completion> | null>;

export function isCreatedProducer(summary: Summary, producer: Producer | undefined): boolean {
  return summary.key.kind === "body" && isCreatedAt(summary.key.execution.instance.body, producer);
}

export function isCreatedAt(body: BodyId, producer: Producer | undefined): boolean {
  if (producer?.path !== null) return false;
  if (producer.kind === "allocation") return producer.at.kind === "node"
    && producer.at.node.kind === "body" && producer.at.node.value.body === body;
  return producer.kind === "created-call-result" && producer.at.body === body;
}

function isImmutableAt(body: BodyId, producer: Producer | undefined): boolean {
  return producer?.path === null && (producer.kind === "immutable-string"
    || (producer.kind === "immutable-call-result" || producer.kind === "immutable-operation-result") && producer.at.body === body);
}

export function calleeValueRole(summary: Summary, producer: Producer | undefined): "value" | "handle" | null {
  if (summary.key.kind !== "body" || producer === undefined || producer.path !== null) return null;
  const body = summary.key.execution.instance.body;
  switch (producer.kind) {
    case "allocation": {
      const at = producer.at;
      const node = at.kind === "node" ? at.node : null;
      return node?.kind === "body" && node.value.body === body ? "value" : null;
    }
    case "immutable-string": return "value";
    case "immutable-call-result": case "immutable-operation-result": case "created-call-result": case "code-value":
      return producer.at.body === body ? "value" : null;
    case "handle-formation": case "returned-handle": return producer.at.body === body ? "handle" : null;
    default: return null;
  }
}

export function createdCompletionSource<Exit extends Completion>(deps: BodyRoundDeps, call: Call, summary: Summary,
  exit: Exit, wanted: CreatedCompletionSource<Exit>["origin"] | "discarded"): DataflowResult<CreatedCompletionSource<Exit> | null> {
  const { account } = deps;
  const setup = chargeWork(account, 1);
  if (setup !== null) return setup;
  if (!(exit === "return" ? summary.returns : summary.unwinds) || summary.key.kind !== "body")
    return { kind: "complete", value: null };
  const selected = exit === "return" ? summary.result : summary.thrown;
  const result = summary.arena.origins[selected];
  if (result?.id !== selected) return bodyFrontier("A selected reference call retains its actual finite completion.");
  const alternatives = result.producers;
  let created: Set<BoundProducerId> | null = null;
  let origin: CreatedCompletionSource<Exit>["origin"] | null = null;
  for (let index = 0; index < alternatives.length; index += 1) {
    const work = chargeWork(account, 2);
    if (work !== null) return work;
    const identity = alternatives[index];
    const bound = identity === undefined ? undefined : summary.arena.boundProducers[identity];
    if (identity === undefined || bound === undefined || bound.id !== identity)
      return bodyFrontier("A reference completion retains its actual qualified producer alternatives.");
    const source = summary.arena.producers[bound.producer];
    const kind = isCreatedProducer(summary, source) ? "created-call-result"
      : isImmutableAt(summary.key.execution.instance.body, source) ? "immutable-call-result" : null;
    if (kind === null || wanted !== "discarded" && kind !== wanted) continue;
    if (origin !== null && origin !== kind) return bodyFrontier("A selected native result must retain compatible backing on its actual completion.");
    origin = kind;
    const retained = chargeResultEntries(account, created === null ? 2 : 1);
    if (retained !== null) return retained;
    created ??= new Set();
    created.add(identity);
  }
  if (created === null || origin === null) return { kind: "complete", value: null };
  const qualified = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
  if (qualified !== null) return qualified;
  const selectedBindings = summary.key.execution.instance.bindings;
  if (selectedBindings.kind !== "instantiated")
    return bodyFrontier("A created completion retains its actual concrete callee bindings.");
  const bindings = selectedBindings.bindings;
  const presentCreated = origin === "created-call-result" && created.size === alternatives.length && result.kind === "complete" && !result.includesAbsence;
  if (call.callee.kind === "direct" || call.callee.kind === "indirect") return { kind: "complete", value: {
    exit, summary, origins: created, declaration: call.callee.resolution.decision.api.declaration, bindings, presentCreated, origin } };
  const body = call.callee.kind === "body" ? call.callee.instance.body : call.callee.kind === "construction"
    ? call.callee.execution.instance.body : summary.key.execution.instance.body;
  const read = chargeWork(account, body.length);
  if (read !== null) return read;
  const owner = decodeBodyId(body);
  if (owner.kind !== "decoded") return bodyFrontier("A selected placed initializer has its actual body owner.");
  return { kind: "complete", value: { exit, summary, origins: created, declaration: owner.value.owner, bindings, presentCreated, origin } };
}

export function admitCreatedCompletion(deps: BodyRoundDeps, proof: CreatedCompletionSource<Completion>, exit: Completion,
  summary: Summary, value: AppliedProducerValue,
  at: AppliedProducerValue["at"], context: AppliedProducerValue["context"]): DataflowStop | boolean {
  const work = chargeWork(deps.account, 1);
  if (work !== null) return work;
  const owner = value.producer.owner;
  return proof.exit === exit && proof.summary === summary && value.at === at && value.context === context && owner.kind === "summary"
    && owner.key === summary.key && proof.origins.has(value.producer.producer);
}
