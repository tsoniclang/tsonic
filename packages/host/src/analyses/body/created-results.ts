import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BodyId, BoundProducerId, DefId, OpenBoundaryId, OriginsId, PlaceId, ValueContextId } from "../../ids/contract.js";
import { decodeBodyId } from "../../ids/index.js";
import type { AppliedOriginsValue, AppliedProducerValue, AppliedSummary, BoundProducer, CallResultOrigin, CaptureBinding, FieldInputSubject, InitializationPoint, MirPoint, OpenBoundaryRef, Producer, RelationalArena, Summary, SummaryKey, ValueArgument, ValueContext } from "../../ir-facts/contract.js";
import { admitSummaryIdentity } from "../../ir-facts/index.js";
import type { MirTerminator } from "../../ir-mir/contract.js";
import type { BindingVector, Execution } from "../../ir-types/contract.js";
import { executionKey } from "../../ir-types/index.js";
import type { BodyRoundDeps } from "./contract.js";
import { bodyFrontier } from "./places.js";

export type ReadCallBoundary = (reference: OpenBoundaryRef) => OpenBoundaryId | DataflowStop;
export type CompletionImage = BoundProducerId | ((value: AppliedProducerValue) => BoundProducerId | DataflowStop) | null;

type Call = Extract<MirTerminator, { readonly kind: "call" }>;
type Completion = CallResultOrigin["exit"];

export function iteratorCompletion(account: DataflowAccount, callee: Extract<Call["callee"], { kind: "iterator" }>, block: BlockId,
  target: DefId | SummaryKey): Extract<CallResultOrigin["callee"], { kind: "iterator" }> | DataflowStop {
  const paid = chargeWork(account, 2) ?? chargeResultEntries(account, 1);
  if (paid !== null) return paid;
  let definition: DefId;
  if (typeof target === "string") definition = target;
  else if (target.kind === "declared") definition = target.execution.request.definition;
  else {
    const body = target.execution.instance.body;
    const width = chargeWork(account, body.length);
    if (width !== null) return width;
    const decoded = decodeBodyId(body);
    if (decoded.kind !== "decoded") return bodyFrontier("An iterator completion requires its actual reached body owner.");
    definition = decoded.value.owner;
  }
  const role = callee.role;
  if (typeof role === "string") return { kind: "iterator", role, block, definition };
  const read = chargeWork(account, 2) ?? chargeResultEntries(account, 1);
  return read ?? { kind: "iterator", role: { arm: role.arm, member: role.member }, block, definition };
}

export interface ProjectedBinding {
  readonly producer: BoundProducerId;
  readonly projected: ReadonlyMap<number, number> | null;
}

export interface CreatedCompletionSource<Exit extends Completion> {
  readonly exit: Exit;
  readonly summary: Summary;
  readonly origins: ReadonlySet<BoundProducerId>;
  readonly declaration: DefId;
  readonly bindings: BindingVector;
  readonly presentCreated: boolean;
  readonly boundCallables: number;
  readonly origin: "created-call-result" | "immutable-call-result";
}

export interface CreatedCompletion<Exit extends Completion> extends CreatedCompletionSource<Exit> {
  readonly producer: BoundProducerId;
  readonly retainsCells: boolean;
  projected: Map<number, number> | null;
}

export type CreatedReturn = CreatedCompletion<"return">;

export interface ImmutableCompletion extends CreatedCompletionSource<Completion> {
  readonly producer: BoundProducerId | null;
  readonly boundValue: ((application: AppliedSummary, value: AppliedProducerValue, boundary: ReadCallBoundary) => BoundProducerId | DataflowStop) | null;
}

export function completionImage(completion: ImmutableCompletion | CreatedCompletion<Completion> | null,
  application: AppliedSummary, boundary: ReadCallBoundary): CompletionImage {
  const read = completion !== null && "boundValue" in completion ? completion.boundValue : null;
  const ordinary = completion?.producer ?? null;
  return read === null ? ordinary : value => value.callableReceiver !== undefined ? read(application, value, boundary)
    : ordinary ?? bodyFrontier("A completed callable retains its actual receiver or its ordinary value.");
}

export type CreatedReturns = ReadonlyMap<BlockId, CreatedReturn>;

export type FormedInput = { readonly place: PlaceId; readonly subject: number | "receiver" | "callable-receiver" | `capture:${number}` };
export type FormedInputs = ReadonlyMap<FormedInput["subject"], FormedInput>;

export interface ReceivedHandle {
  readonly factory: Summary;
  readonly block: BlockId;
  readonly call: Call;
  readonly producer: BoundProducerId;
  readonly context: ValueContextId;
  readonly saved: ValueContextId;
  effects: ReceivedEffects | null;
  inputs: FormedInputs | null;
}

export type ReceivedNeed = Extract<InitializationPoint, { readonly kind: "drive-field-need" }> |
  { readonly kind: "cell"; readonly point: Extract<InitializationPoint, { readonly kind: "drive-cell-need" }>;
    readonly slot: number; readonly credited: Set<number> };

interface ReceivedEffects {
  readonly needs: ReceivedNeed[];
  computation: Execution | null;
  returned: Set<number> | null;
  unwound: Set<number> | null;
}

export interface ReceivedHandles {
  readonly summary: Summary;
  readonly subjects: ReadonlyMap<BoundProducerId, ReceivedHandle>;
  boundEffects: boolean;
}

export type ReceiveHandles = (block: BlockId, summary: Summary) => DataflowResult<ReceivedHandles | null>;

export function receivedSubject(deps: BodyRoundDeps, received: ReceivedHandles, applied: AppliedSummary, value: AppliedProducerValue):
  ReceivedHandle | DataflowStop | null {
  const read = chargeWork(deps.account, 5);
  if (read !== null) return read;
  const reference = value.producer;
  if (received.summary !== applied.source || reference.owner.kind !== "summary" || reference.owner.key !== received.summary.key
    || value.at !== applied.at || value.context !== applied.context)
    return bodyFrontier("A received handle retains its exact selected result and caller application.");
  return received.subjects.get(reference.producer) ?? null;
}

export function receivedImage(deps: BodyRoundDeps, received: ReceivedHandles | null, applied: AppliedSummary, ordinary: CompletionImage) {
  if (received === null) return ordinary;
  return (alternative: AppliedProducerValue): BoundProducerId | DataflowStop => {
    const row = receivedSubject(deps, received, applied, alternative);
    if (row === null) return typeof ordinary === "function" ? ordinary(alternative) : ordinary ?? bodyFrontier("A returned alternative retains its exact applied completion producer.");
    return "kind" in row ? row : row.producer;
  };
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
  return { kind: "complete", value: subjects === null ? null : { summary, subjects, boundEffects: false } };
}

export function bindReceivedEffects(deps: BodyRoundDeps, received: ReceivedHandles, applied: AppliedSummary,
  locals: readonly number[], inputsOf: ((handle: ReceivedHandle, needs: readonly ReceivedNeed[]) => DataflowResult<FormedInputs | null>) | null): DataflowStop | null {
  const setup = chargeWork(deps.account, 2);
  if (setup !== null) return setup;
  if (received.summary !== applied.source) return bodyFrontier("Returned suspension effects require the same selected factory.");
  if (received.boundEffects) return null;
  for (const handle of received.subjects.values()) {
    const keep = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 2);
    if (keep !== null) return keep;
    handle.effects = { needs: [], computation: null, returned: null, unwound: null };
  }
  const rows = applied.initialization;
  for (let ordinal = 0; ordinal < rows.length; ordinal++) {
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    const row = rows[ordinal];
    if (row === undefined) return bodyFrontier("Applied initialization retains each actual row of the selected factory.");
    const point = row.point;
    if (point.kind !== "completed" && point.kind !== "drive-field-need" && point.kind !== "drive-cell-need") continue;
    const select = chargeWork(deps.account, 4);
    if (select !== null) return select;
    const reference = point.handle;
    const effects = received.subjects.get(reference.producer)?.effects;
    if (effects == null) continue;
    if (reference.owner.kind !== "summary" || reference.owner.key !== received.summary.key)
      return bodyFrontier("An escaping handle's effects belong to the selected factory.");
    const cell = row.cell;
    const condition = row.condition.alternatives;
    if (point.kind === "drive-field-need") {
      if (cell !== null || condition.length !== 0) return bodyFrontier("A deferred field is an actual default need of its handle.");
      const append = chargeResultEntries(deps.account, 1);
      if (append !== null) return append;
      effects.needs.push(point);
      continue;
    }
    if (point.kind === "drive-cell-need") {
      const admission = chargeWork(deps.account, 6);
      if (admission !== null) return admission;
      if (cell === null) {
        const original = received.summary.initialization.cells[point.cell];
        const binding = original === undefined ? undefined : applied.cells[original];
        const actual = binding?.kind === "located" ? binding.same : null;
        const slot = actual == null ? undefined : locals[actual.cell];
        if (condition.length !== 0 || slot === undefined) return bodyFrontier("A deferred cell read requires its actual bound location.");
        const retain = chargeResultEntries(deps.account, 3);
        if (retain !== null) return retain;
        effects.needs.push({ kind: "cell", point, slot, credited: new Set() });
      } else {
        const need = effects.needs[effects.needs.length - 1];
        const local = cell.kind === "cell" ? locals[cell.index] : undefined;
        if (need?.kind !== "cell" || need.point !== point || local === undefined || condition.length !== 1 || condition[0]?.length !== 0)
          return bodyFrontier("A deferred read credit belongs to that same read and an actual caller cell.");
        const keep = chargeResultEntries(deps.account, 1);
        if (keep !== null) return keep;
        need.credited.add(local);
      }
      continue;
    }
    const returned = point.exit === "return";
    const slots = returned ? effects.returned : effects.unwound;
    if (cell === null) {
      if (slots !== null || condition.length !== 0) return bodyFrontier("A returned handle has one default for each finite completion.");
      const execution = point.computation;
      if (effects.computation !== null && execution !== effects.computation) {
        const width = admitSummaryIdentity({ kind: "body", execution }, deps.account)
          ?? admitSummaryIdentity({ kind: "body", execution: effects.computation }, deps.account);
        if (width !== null) return width;
        if (executionKey(execution) !== executionKey(effects.computation)) return bodyFrontier("Both handle exits name the same selected computation.");
      }
      const keep = chargeResultEntries(deps.account, 1);
      if (keep !== null) return keep;
      effects.computation = execution;
      if (returned) effects.returned = new Set();
      else effects.unwound = new Set();
    } else {
      const check = chargeWork(deps.account, 4);
      if (check !== null) return check;
      if (slots === null || condition.length !== 1 || condition[0]?.length !== 0) return bodyFrontier("A returned handle credit requires its actual definite cell.");
      if (cell.kind === "written" || cell.kind === "fresh") continue;
      if (cell.kind !== "cell") return bodyFrontier("A credited handle completion retains its actual bound caller cell.");
      const slot = locals[cell.index];
      if (slot === undefined) return bodyFrontier("A bound caller cell has its actual executing storage slot.");
      if (!slots.has(slot)) {
        const add = chargeResultEntries(deps.account, 1);
        if (add !== null) return add;
        slots.add(slot);
      }
    }
  }
  for (const handle of received.subjects.values()) {
    const verify = chargeWork(deps.account, 3);
    if (verify !== null) return verify;
    const actual = handle.effects;
    if (actual == null || actual.computation === null || actual.returned === null || actual.unwound === null)
      return bodyFrontier("A received handle has both earned completion relations from the selected factory.");
    if (inputsOf !== null && actual.needs.length !== 0) {
      const inputs = inputsOf(handle, actual.needs);
      if (inputs.kind !== "complete") return inputs;
      handle.inputs = inputs.value;
    }
  }
  received.boundEffects = true;
  return null;
}

export function visitSavedFieldInputs(deps: BodyRoundDeps, factory: Summary, handle: ReceivedHandle, slot: FieldInputSubject,
  visit: (subject: FieldInputSubject) => DataflowStop | null): DataflowStop | null {
  const start = chargeWork(deps.account, 6);
  if (start !== null) return start;
  const arena = factory.arena;
  const saved = arena.contexts[handle.saved];
  if (saved?.id !== handle.saved) return bodyFrontier("A delayed field retains its original saved input context.");
  const argument = slot.kind === "parameter" ? saved.arguments[slot.index] : null;
  const capture = slot.kind === "capture" ? saved.captures[slot.index] : null;
  const value = slot.kind === "receiver" ? saved.receiver : argument?.kind === "provided" ? argument.origins
    : capture != null && "origins" in capture ? capture.origins : null;
  const id = value === null ? null : arena.origins[value];
  const located = capture != null && "location" in capture ? capture.location : null;
  if (located === null && (id?.kind !== "complete" || id.includesAbsence || id.producers.length === 0))
    return bodyFrontier("A deferred object input retains its evaluated factory binding.");
  const count = located === null ? id?.producers.length ?? 0 : 1;
  for (let index = 0; index < count; index++) {
    const read = chargeWork(deps.account, 6);
    if (read !== null) return read;
    const original = located ?? id?.producers[index];
    const bound = original === undefined ? undefined : arena.boundProducers[original];
    const subject = bound === undefined ? undefined : arena.producers[bound.producer];
    if (subject?.path !== null || subject.kind !== "parameter" && subject.kind !== "receiver" && subject.kind !== "capture")
      return bodyFrontier("A factory's saved field input requires its actual evaluated object transport.");
    const stopped = visit(subject);
    if (stopped !== null) return stopped;
  }
  return null;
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
  DataflowResult<ImmutableCompletion | null>;

export function completionOriginAt(body: BodyId, producer: Producer | undefined): CreatedCompletionSource<Completion>["origin"] | null {
  if (producer?.path !== null) return null;
  switch (producer.kind) {
    case "allocation": return producer.at.kind === "node" && producer.at.node.kind === "body"
      && producer.at.node.value.body === body ? "created-call-result" : null;
    case "created-call-result": case "immutable-call-result": return producer.at.body === body ? producer.kind : null;
    case "immutable-string-read": case "immutable-operation-result": case "code-value": return producer.at.body === body ? "immutable-call-result" : null;
    case "immutable-string": return "immutable-call-result";
    case "stored-call-value": return producer.at.body === body ? producer.completion : null;
    default: return null;
  }
}

export function calleeValueRole(summary: Summary, producer: Producer | undefined): "value" | "handle" | "open" | null {
  if (summary.key.kind !== "body" || producer === undefined || producer.path !== null) return null;
  const body = summary.key.execution.instance.body;
  switch (producer.kind) {
    case "allocation": {
      const at = producer.at;
      const node = at.kind === "node" ? at.node : null;
      return node?.kind === "body" && node.value.body === body ? "value" : null;
    }
    case "immutable-string": return "value";
    case "open-call-result": return producer.at.body === body ? "open" : null;
    case "immutable-string-read": case "immutable-call-result": case "immutable-operation-result": case "created-call-result": case "stored-call-value": case "code-value": case "suspension-input":
      return producer.at.body === body ? "value" : null;
    case "handle-formation": case "returned-handle": return producer.at.body === body ? "handle" : null;
    default: return null;
  }
}

export function createdCompletionSource<Exit extends Completion>(deps: BodyRoundDeps, call: Call, summary: Summary,
  exit: Exit, origin: CreatedCompletionSource<Exit>["origin"]): DataflowResult<CreatedCompletionSource<Exit> | null> {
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
  let boundCallables = 0;
  for (let index = 0; index < alternatives.length; index += 1) {
    const work = chargeWork(account, 2);
    if (work !== null) return work;
    const identity = alternatives[index];
    const bound = identity === undefined ? undefined : summary.arena.boundProducers[identity];
    if (identity === undefined || bound === undefined || bound.id !== identity)
      return bodyFrontier("A reference completion retains its actual qualified producer alternatives.");
    const source = summary.arena.producers[bound.producer];
    const kind = completionOriginAt(summary.key.execution.instance.body, source);
    if (kind !== origin) continue;
    if (source !== undefined && "callableReceiver" in source) ++boundCallables;
    const retained = chargeResultEntries(account, created === null ? 2 : 1);
    if (retained !== null) return retained;
    created ??= new Set();
    created.add(identity);
  }
  if (created === null) return { kind: "complete", value: null };
  const qualified = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
  if (qualified !== null) return qualified;
  const selectedBindings = summary.key.execution.instance.bindings;
  if (selectedBindings.kind !== "instantiated")
    return bodyFrontier("A created completion retains its actual concrete callee bindings.");
  const bindings = selectedBindings.bindings;
  const presentCreated = origin === "created-call-result" && created.size === alternatives.length && result.kind === "complete" && !result.includesAbsence;
  if (call.callee.kind === "direct" || call.callee.kind === "indirect") return { kind: "complete", value: {
    exit, summary, origins: created, declaration: call.callee.resolution.decision.api.declaration, bindings, presentCreated, origin, boundCallables } };
  const body = call.callee.kind === "body" ? call.callee.instance.body : call.callee.kind === "construction"
    ? call.callee.execution.instance.body : summary.key.execution.instance.body;
  const read = chargeWork(account, body.length);
  if (read !== null) return read;
  const owner = decodeBodyId(body);
  if (owner.kind !== "decoded") return bodyFrontier("A selected placed initializer has its actual body owner.");
  return { kind: "complete", value: { exit, summary, origins: created, declaration: owner.value.owner, bindings, presentCreated, origin, boundCallables } };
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
