import type { DataflowAccount, DataflowResult } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { BoundProducerId, OriginsId, PlaceId, ProjectionPathId, ValueContextId } from "../ids/contract.js";
import type { MemberSelection } from "../ir-tir/contract.js";
import type { MirBody, MirCallee, MirClosureCapture } from "../ir-mir/contract.js";
import type { Execution, ReferenceArgumentView } from "../ir-types/contract.js";
import { sameInstance } from "../ir-types/index.js";
import { projectCallFields } from "./apply-summary.js";
import type { ExecutionValues, FactsVerificationContext, FieldInputSubject, HandleDriveWitness, InitializationPoint, ProjectionPath, RelationalArena, Summary, ValueContext } from "./contract.js";
import { handleTargetAt, receivedValuePoint, returnedHandleAt, sameFieldProjection, validIndex } from "./verify-relations.js";
import { admitArtifactIdentity, admitExecutionIdentity, selectedMirBody } from "./verification.js";
import { sameSource, sameSummary } from "./verify-position.js";
import { boundCallSummary } from "./summary-key.js";
import { staticInitializationCellOf } from "./apply-initialization.js";

type Need = Extract<InitializationPoint, { readonly kind: "field-need" }>;
type BodyNeed = Extract<Need["at"], { readonly kind: "body" }>;
export type ReadFieldValues = () => DataflowResult<ExecutionValues | null>;

function projectedInput(account: DataflowAccount, context: FactsVerificationContext, caller: Execution, source: Summary, sourcePath: ProjectionPathId,
  view: ReferenceArgumentView | null, inputs: RelationalArena, prefix: ProjectionPathId | null, submitted: Summary, path: ProjectionPathId): DataflowResult<boolean> {
  const setup = chargeWork(account, 2) ?? chargeResultEntries(account, 2);
  if (setup !== null) return setup;
  const suffix: MemberSelection[] = [];
  const body = context.tirBody(caller.instance);
  const unavailable = accountFailure(account);
  if (unavailable !== null) return unavailable;
  const transported = projectCallFields(account, source.arena.projections, sourcePath, view, { lexical: body.lexicalBindings, scopeOf: context.bindingScopeOf },
    member => {
      const keep = chargeResultEntries(account, 1);
      if (keep === null) suffix.push(member);
      return keep;
    });
  if (transported.kind !== "complete" || !transported.value) return transported;
  let received: ProjectionPathId | null = path;
  while (suffix.length !== 0) {
    const read = chargeWork(account, 3);
    if (read !== null) return read;
    if (received === null) return { kind: "complete", value: false };
    const candidate: ProjectionPath | undefined = submitted.arena.projections[received];
    if (candidate?.id !== received || candidate.projection.kind !== "field" || candidate.parent !== null && candidate.parent >= received)
      return { kind: "complete", value: false };
    const expected = suffix.pop();
    if (expected === undefined) return { kind: "complete", value: false };
    const same = sameFieldProjection(expected, candidate.projection.member, account);
    if (same !== true) return same === false ? { kind: "complete", value: false } : same;
    received = candidate.parent;
  }
  return sameFieldPrefix(account, inputs, prefix, submitted, received);
}

function sameFieldPrefix(account: DataflowAccount, inputs: RelationalArena, prefix: ProjectionPathId | null,
  submitted: Summary, received: ProjectionPathId | null): DataflowResult<boolean> {
  while (prefix !== null && received !== null) {
    const read = chargeWork(account, 6);
    if (read !== null) return read;
    const original: ProjectionPath | undefined = inputs.projections[prefix];
    const candidate: ProjectionPath | undefined = submitted.arena.projections[received];
    if (candidate?.id !== received || candidate.projection.kind !== "field" || candidate.parent !== null && candidate.parent >= received
      || original?.id !== prefix || original.projection.kind !== "field" || original.parent !== null && original.parent >= prefix)
      return { kind: "complete", value: false };
    const same = sameFieldProjection(original.projection.member, candidate.projection.member, account);
    if (same !== true) return same === false ? { kind: "complete", value: false } : same;
    received = candidate.parent;
    prefix = original.parent;
  }
  return { kind: "complete", value: prefix === null && received === null };
}

type MatchPath = (prefix: ProjectionPathId | null) => DataflowResult<boolean>;

function activationInput(account: DataflowAccount, inputs: ExecutionValues, id: ValueContextId, slot: FieldInputSubject, subject: FieldInputSubject,
  mir: MirBody, at: BodyNeed, lexical: MirClosureCapture | null, matches: MatchPath): DataflowResult<boolean> {
  const paid = chargeWork(account, 7);
  if (paid !== null) return paid;
  const arena = inputs.arena;
  const values = arena.contexts[id];
  if (values?.id !== id) return { kind: "complete", value: false };
  const argument = slot.kind === "parameter" ? values.arguments[slot.index] : null;
  const capture = slot.kind === "capture" ? values.captures[slot.index] : undefined;
  if (lexical?.capture === "captured-location") {
    if (slot.kind !== "capture" || capture?.index !== slot.index || !("cell" in capture)) return { kind: "complete", value: false };
    const read = chargeWork(account, 8);
    if (read !== null) return read;
    const base = mir.places[lexical.place]?.base;
    const local = base?.kind === "local" ? mir.locals[base.local] : undefined;
    const cell = arena.cells[capture.cell];
    const location = arena.boundProducers[capture.location];
    const source = location === undefined ? undefined : arena.producers[location.producer];
    if (cell?.id !== capture.cell || location?.id !== capture.location || source?.id !== location.producer || source.path !== null
      || local?.source === null || local?.source === undefined || local.source.body !== lexical.local.body || local.source.local !== lexical.local.local)
      return { kind: "complete", value: false };
    if (local.role.kind === "capture") {
      const entry = arena.contexts[0]?.captures[local.role.index];
      if (entry === undefined || !("location" in entry) || entry.cell !== capture.cell || entry.location !== capture.location)
        return { kind: "complete", value: false };
    } else if (cell.role.kind !== "local" || cell.role.local !== local.id || source.kind !== "local"
      || source.local.body !== local.source.body || source.local.local !== local.source.local) return { kind: "complete", value: false };
    return pointInput(account, inputs, at, lexical.place, subject, matches);
  }
  const value = slot.kind === "receiver" ? values.receiver : argument?.kind === "provided" ? argument.origins
    : slot.kind === "capture" && capture?.index === slot.index && "origins" in capture ? capture.origins : null;
  return relativeInput(account, inputs, value, subject, matches);
}

function relativeInput(account: DataflowAccount, inputs: ExecutionValues, value: OriginsId | null, subject: FieldInputSubject,
  matches: MatchPath): DataflowResult<boolean> {
  const arena = inputs.arena;
  const origins = value === null ? null : arena.origins[value];
  if (origins?.kind !== "complete" || origins.id !== value) return { kind: "complete", value: false };
  if (subject.kind === "capture") {
    const admitted = chargeWork(account, 2);
    if (admitted !== null) return admitted;
    const captures = arena.contexts[0]?.captures;
    const entry = captures !== undefined && validIndex(subject.index, captures.length) ? captures[subject.index] : undefined;
    if (entry?.index !== subject.index) return { kind: "complete", value: false };
    if ("cell" in entry) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const role = arena.cells[entry.cell]?.role;
      const location = arena.boundProducers[entry.location];
      const source = location === undefined ? undefined : arena.producers[location.producer];
      if (role?.kind !== "capture" || role.index !== subject.index || source?.kind !== "capture" || source.index !== subject.index || source.path !== null)
        return { kind: "complete", value: false };
    }
  }
  for (let index = 0; index < origins.producers.length; index++) {
    const read = chargeWork(account, 3);
    if (read !== null) return read;
    const root = origins.producers[index];
    const bound = root === undefined ? undefined : arena.boundProducers[root];
    const producer = bound === undefined || bound.id !== root ? undefined : arena.producers[bound.producer];
    if (producer === undefined || producer.id !== bound?.producer || producer.kind !== subject.kind) continue;
    if (producer.kind !== "receiver" && (subject.kind === "receiver" || !Object.is(producer.index, subject.index)
      || producer.kind === "parameter" && !validIndex(subject.index, inputs.execution.provided))) continue;
    const match = matches(producer.path);
    if (match.kind !== "complete" || match.value) return match;
  }
  return { kind: "complete", value: false };
}

export function executionInput(account: DataflowAccount, context: FactsVerificationContext, execution: Execution): DataflowResult<ExecutionValues | null> {
  const read = admitExecutionIdentity(execution, account) ?? chargeWork(account, 1);
  if (read !== null) return read;
  const inputs = context.executionValuesOf(execution);
  const open = accountFailure(account) ?? chargeWork(account, 2);
  if (open !== null) return open;
  if (inputs !== null && inputs.execution !== execution) {
    const exact = sameSummary({ kind: "body", execution }, { kind: "body", execution: inputs.execution }, account);
    if (exact.kind !== "complete") return exact;
    if (!exact.value) return { kind: "complete", value: null };
  }
  return { kind: "complete", value: inputs };
}

export function matchesDirectInput(account: DataflowAccount, readValues: ReadFieldValues, at: BodyNeed,
  place: PlaceId, subject: FieldInputSubject, submitted: Summary, parent: ProjectionPathId | null): DataflowResult<boolean> {
  const ready = readValues();
  if (ready.kind !== "complete") return ready;
  if (ready.value === null) return { kind: "complete", value: false };
  const inputs = ready.value;
  return pointInput(account, inputs, at, place, subject, prefix => sameFieldPrefix(account, inputs.arena, prefix, submitted, parent));
}

function pointInput(account: DataflowAccount, inputs: ExecutionValues, at: BodyNeed,
  place: PlaceId, subject: FieldInputSubject, matches: MatchPath): DataflowResult<boolean> {
  const points = inputs.origins.points;
  let lower = 0, upper = points.length;
  while (lower < upper) {
    const paid = chargeWork(account, 4);
    if (paid !== null) return paid;
    const middle = lower + Math.floor((upper - lower) / 2);
    const sample = points[middle];
    if (sample === undefined) return { kind: "complete", value: false };
    const order = sample.point.block - at.point.block || (sample.point.statement ?? Infinity) - (at.point.statement ?? Infinity)
      || sample.place - place;
    if (order < 0) lower = middle + 1;
    else if (order > 0) upper = middle;
    else {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      return relativeInput(account, inputs, sample.origins, subject, matches);
    }
  }
  return { kind: "complete", value: false };
}

export function matchesAppliedField(account: DataflowAccount, context: FactsVerificationContext, submitted: Summary, at: BodyNeed,
  point: Need, selected: Execution, original: Summary, slot: FieldInputSubject, path: ProjectionPathId, received: BoundProducerId | null, view: ReferenceArgumentView | null,
  node: number, drive: HandleDriveWitness | null, readValues: ReadFieldValues, mir: MirBody, lexical: MirClosureCapture | null): DataflowResult<boolean> {
  const ready = readValues();
  if (ready.kind !== "complete") return ready;
  const inputs = ready.value;
  if (inputs === null) return { kind: "complete", value: false };
  if (drive !== null) {
    const paid = chargeWork(account, 5);
    if (paid !== null) return paid;
    const bound = inputs.arena.boundProducers[drive.producer];
    const formed = bound === undefined ? undefined : inputs.arena.producers[bound.producer];
    if (bound?.id !== drive.producer || bound.context !== drive.context || formed?.kind !== "handle-formation" && formed?.kind !== "returned-handle"
      || (formed.kind === "returned-handle" ? formed.source !== received : received !== null)
      || formed.block !== drive.block || formed.at.node !== drive.node || formed.at.body !== at.execution.instance.body)
      return { kind: "complete", value: false };
  }
  const activations = inputs.origins.activations;
  let lower = 0, upper = activations.length;
  while (lower < upper) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const middle = lower + Math.floor((upper - lower) / 2);
    const row = activations[middle];
    if (row === undefined) return { kind: "complete", value: false };
    if (row.point.block < at.point.block) lower = middle + 1;
    else upper = middle;
  }
  for (let position = lower; position < activations.length; position++) {
    const step = chargeWork(account, 6);
    if (step !== null) return step;
    const activation = activations[position];
    if (activation === undefined || activation.point.block !== at.point.block) break;
    if (activation.point.statement !== null || activation.node !== node || activation.caller !== 0 || drive !== null && activation.context !== drive.context) continue;
    const actual = activation.activation;
    if (actual !== selected.instance) {
      const keys = chargeWork(account, actual.body.length + selected.instance.body.length) ?? admitArtifactIdentity(actual.bindings, account)
        ?? admitArtifactIdentity(selected.instance.bindings, account);
      if (keys !== null) return keys;
      if (!sameInstance(actual, selected.instance)) continue;
    }
    const match = activationInput(account, inputs, activation.context, slot, point.subject, mir, at, lexical,
      prefix => projectedInput(account, context, at.execution, original, path, view, inputs.arena, prefix, submitted, point.path));
    if (match.kind !== "complete" || match.value) return match;
  }
  return { kind: "complete", value: false };
}

function savedFieldViews(account: DataflowAccount, factory: Summary, held: ValueContext, slot: FieldInputSubject, callee: Extract<MirCallee, { kind: "direct" }>,
  visit: (view: ReferenceArgumentView | null) => DataflowResult<boolean>): DataflowResult<boolean> {
  const open = chargeWork(account, 5);
  if (open !== null) return open;
  const argument = slot.kind === "parameter" ? held.arguments[slot.index] : null;
  const capture = slot.kind === "capture" ? held.captures[slot.index] : undefined;
  const location = capture !== undefined && "location" in capture ? capture.location : null;
  const value = slot.kind === "receiver" ? held.receiver : argument?.kind === "provided" ? argument.origins
    : capture !== undefined && "origins" in capture ? capture.origins : null;
  const origins = value === null ? null : factory.arena.origins[value];
  if (location === null && (origins?.kind !== "complete" || origins.includesAbsence || origins.producers.length === 0)) return { kind: "complete", value: false };
  const length = location !== null ? 1 : origins?.producers.length ?? 0;
  for (let ordinal = 0; ordinal < length; ordinal++) {
    const select = chargeWork(account, 7);
    if (select !== null) return select;
    const actual = location ?? origins?.producers[ordinal];
    const target = actual === undefined ? undefined : factory.arena.boundProducers[actual];
    const subject = target === undefined ? undefined : factory.arena.producers[target.producer];
    if (target?.id !== actual || subject?.path !== null || subject.kind !== "parameter" && subject.kind !== "receiver" && subject.kind !== "capture")
      return { kind: "complete", value: false };
    const mapping = subject.kind === "parameter" ? callee.resolution.decision.parameters[subject.index] : null;
    if (subject.kind === "parameter" && (mapping?.kind !== "reference-argument" && mapping?.kind !== "argument"
      && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument" || mapping.passing !== "by-value")) return { kind: "complete", value: false };
    const match = visit(mapping?.kind === "reference-argument" ? mapping.view : null);
    if (match.kind !== "complete" || !match.value) return match;
  }
  return { kind: "complete", value: true };
}

export function matchesReceivedField(account: DataflowAccount, context: FactsVerificationContext, submitted: Summary, at: BodyNeed,
  point: Need, factory: Summary, need: Extract<InitializationPoint, { kind: "drive-field-need" }>, callee: Extract<MirCallee, { kind: "direct" }>,
  selected: Execution, node: number, drive: HandleDriveWitness, readValues: ReadFieldValues, mir: MirBody): DataflowResult<boolean> {
  const paid = chargeWork(account, 6);
  if (paid !== null) return paid;
  const source = need.handle.producer;
  const bound = factory.arena.boundProducers[source];
  const held = bound === undefined ? undefined : factory.arena.contexts[bound.context];
  if (bound?.id !== source || held === undefined || held.id !== bound.context) return { kind: "complete", value: false };
  return savedFieldViews(account, factory, held, need.input, callee, view =>
    matchesAppliedField(account, context, submitted, at, point, selected, factory, need.input, need.path, source, view, node, drive, readValues, mir, null));
}

function matchesDeferredCell(account: DataflowAccount, source: Summary, formal: number, summary: Summary, selected: number,
  held: ValueContext | undefined, factoryHeld: ValueContext | null): DataflowResult<boolean> {
  const read = chargeWork(account, 6);
  if (read !== null) return read;
  const original = source.initialization.cells[formal];
  const mapped = summary.initialization.cells[selected];
  if (original === undefined || mapped === undefined) return { kind: "complete", value: false };
  const role = source.arena.cells[original]?.role;
  if (role?.kind === "capture") {
    if (factoryHeld !== null) {
      for (let index = 0; index < factoryHeld.captures.length; index++) {
        const step = chargeWork(account, 5);
        if (step !== null) return step;
        const previous = factoryHeld.captures[index], received = held?.captures[index];
        if (previous?.index === index && "cell" in previous && previous.cell === original && received?.index === index
          && "cell" in received && received.cell === mapped) return { kind: "complete", value: true };
      }
      return { kind: "complete", value: false };
    }
    const capture = held?.captures[role.index];
    return { kind: "complete", value: capture?.index === role.index && "cell" in capture && capture.cell === mapped };
  }
  const left = staticInitializationCellOf(source, original, account);
  if (left.kind !== "complete") return left;
  if (left.value === null) return { kind: "complete", value: false };
  const right = staticInitializationCellOf(summary, mapped, account);
  if (right.kind !== "complete") return right;
  if (right.value === null) return { kind: "complete", value: false };
  const compare = chargeWork(account, left.value.key.length + right.value.key.length);
  if (compare !== null) return compare;
  return left.value.key === right.value.key ? sameSource(left.value.source, right.value.source, account) : { kind: "complete", value: false };
}

export function matchesReceivedCell(account: DataflowAccount, context: FactsVerificationContext, summary: Summary, at: BodyNeed,
  cell: number, factory: Summary, need: Extract<InitializationPoint, { kind: "drive-cell-need" }>, drive: HandleDriveWitness,
  readValues: ReadFieldValues, mir: MirBody): DataflowResult<boolean> {
  const values = readValues();
  if (values.kind !== "complete") return values;
  const check = chargeWork(account, 9);
  if (check !== null) return check;
  const arena = values.value?.arena;
  const held = arena?.boundProducers[drive.producer];
  const producer = held === undefined ? undefined : arena?.producers[held.producer];
  if (held?.id !== drive.producer || held.context !== drive.context || producer?.kind !== "returned-handle" || producer.source !== need.handle.producer
    || producer.id !== held.producer || producer.block !== drive.block || producer.at.node !== drive.node || producer.at.body !== at.execution.instance.body)
    return { kind: "complete", value: false };
  const point = receivedValuePoint(account, producer);
  if (point.kind !== "complete") return point;
  const selected = returnedHandleAt(account, context, mir, at.execution, point.value);
  if (selected.kind !== "complete") return selected;
  if (selected.value === null) return { kind: "complete", value: false };
  const same = sameSummary(selected.value.key, factory.key, account);
  if (same.kind !== "complete" || !same.value) return same;
  const paid = chargeWork(account, 4);
  if (paid !== null) return paid;
  const binding = factory.arena.boundProducers[producer.source];
  const saved = binding === undefined ? undefined : factory.arena.contexts[binding.context];
  if (binding?.id !== producer.source || saved?.id !== binding.context) return { kind: "complete", value: false };
  return matchesDeferredCell(account, factory, need.cell, summary, cell, arena?.contexts[drive.context], saved);
}

export function matchesDeferredNeed(account: DataflowAccount, context: FactsVerificationContext, summary: Summary,
  point: Extract<InitializationPoint, { readonly kind: "drive-field-need" | "drive-cell-need" }>): DataflowResult<boolean> {
  const header = chargeWork(account, 5);
  if (header !== null) return header;
  const handle = point.handle;
  if (context.nativeFacts.handleActivation !== "when-first-driven" || summary.key.kind !== "body" || handle.owner.kind !== "summary")
    return { kind: "complete", value: false };
  const exact = sameSummary(handle.owner.key, summary.key, account);
  if (exact.kind !== "complete" || !exact.value) return exact;
  const paid = chargeWork(account, 5);
  if (paid !== null) return paid;
  const arena = summary.arena;
  const bound = arena.boundProducers[handle.producer];
  const producer = bound === undefined ? undefined : arena.producers[bound.producer];
  if (bound?.id !== handle.producer || producer === undefined || producer.kind !== "handle-formation" && producer.kind !== "returned-handle"
    || producer.id !== bound.producer || producer.path !== null)
    return { kind: "complete", value: false };
  const creator = summary.key.execution;
  const graph = selectedMirBody(creator, context, account);
  if (graph.kind !== "complete") return graph;
  if (graph.value === null) return { kind: "complete", value: false };
  if (producer.kind === "returned-handle") {
    const at = receivedValuePoint(account, producer);
    if (at.kind !== "complete") return at;
    const selected = returnedHandleAt(account, context, graph.value, creator, at.value);
    if (selected.kind !== "complete") return selected;
    const factory = selected.value;
    if (factory === null) return { kind: "complete", value: false };
    const inspect = chargeWork(account, 5);
    if (inspect !== null) return inspect;
    const term = graph.value.blocks[producer.block]?.terminator;
    if (term?.kind !== "call" || term.callee.kind !== "direct") return { kind: "complete", value: false };
    const source = at.value[3];
    const rows = factory.initialization.rows;
    for (let index = 0; index < rows.length; index++) {
      const step = chargeWork(account, 5);
      if (step !== null) return step;
      const row = rows[index];
      if (row?.cell !== null || row.condition !== 0) continue;
      const field = factory.initialization.points[row.point];
      if (field?.kind !== "drive-field-need" && field?.kind !== "drive-cell-need" || field.handle.producer !== source || field.row !== point.row) continue;
      const qualify = chargeWork(account, 6);
      if (qualify !== null) return qualify;
      if (point.kind === "drive-cell-need") {
        if (field.kind !== "drive-cell-need" || field.handle.owner.kind !== "summary") return { kind: "complete", value: false };
        const owner = sameSummary(field.handle.owner.key, factory.key, account);
        if (owner.kind !== "complete" || !owner.value) return owner;
        const same = sameSource(point.read, field.read, account);
        if (same.kind !== "complete" || !same.value) return same;
        const binding = factory.arena.boundProducers[source];
        const saved = binding === undefined ? undefined : factory.arena.contexts[binding.context];
        if (binding?.id !== source || saved?.id !== binding.context) return { kind: "complete", value: false };
        return matchesDeferredCell(account, factory, field.cell, summary, point.cell, arena.contexts[bound.context], saved);
      }
      if (field.kind !== "drive-field-need") return { kind: "complete", value: false };
      const slot = field.input;
      const binding = factory.arena.boundProducers[source];
      const held = binding === undefined ? undefined : factory.arena.contexts[binding.context];
      if (binding?.id !== source || held === undefined || held.id !== binding.context || field.handle.owner.kind !== "summary" || slot.kind !== point.input.kind
        || slot.kind !== "receiver" && point.input.kind !== "receiver" && slot.index !== point.input.index) continue;
      const owner = sameSummary(field.handle.owner.key, factory.key, account);
      if (owner.kind !== "complete") return owner;
      if (!owner.value) continue;
      const read = sameSource(point.read, field.read, account);
      if (read.kind !== "complete" || !read.value) return read;
      return savedFieldViews(account, factory, held, slot, term.callee, view =>
        projectedInput(account, context, creator, factory, field.path, view, arena, null, summary, point.path));
    }
    return { kind: "complete", value: false };
  }
  const target = handleTargetAt(account, context, graph.value, [producer.at.body, producer.at.node, producer.block], "held-value");
  if (target.kind !== "complete") return target;
  if (target.value === null) return { kind: "complete", value: false };
  const pull = chargeWork(account, 2);
  if (pull !== null) return pull;
  const term = graph.value.blocks[producer.block]?.terminator;
  if (term?.kind !== "call" || term.callee.kind !== "direct") return { kind: "complete", value: false };
  const source = boundCallSummary(term, context, account, creator, target.value, null);
  if (source.kind !== "complete") return source;
  if (source.value === null) return { kind: "complete", value: false };
  const lookup = chargeWork(account, 6);
  if (lookup !== null) return lookup;
  const table = source.value.initialization;
  const ordinal = point.row;
  const row = validIndex(ordinal, table.rows.length) ? table.rows[ordinal] : undefined;
  const need = row === undefined ? undefined : table.points[row.point];
  if (point.kind === "drive-cell-need") {
    if (row?.cell !== null || row.condition !== 0 || need?.kind !== "need") return { kind: "complete", value: false };
    const same = sameSource(point.read, need.witness.read, account);
    if (same.kind !== "complete" || !same.value) return same;
    return matchesDeferredCell(account, source.value, need.cell, summary, point.cell, arena.contexts[bound.context], null);
  }
  if (row?.cell !== null || row.condition !== 0 || need?.kind !== "field-need") return { kind: "complete", value: false };
  const slot = need.subject;
  const input = point.input;
  if (input.kind !== slot.kind || input.kind !== "receiver" && slot.kind !== "receiver" && input.index !== slot.index)
    return { kind: "complete", value: false };
  const read = sameSource(point.read, need.witness.read, account);
  if (read.kind !== "complete" || !read.value) return read;
  const binding = chargeWork(account, 4);
  if (binding !== null) return binding;
  const held = arena.contexts[bound.context];
  if (held?.id !== bound.context) return { kind: "complete", value: false };
  const mapping = input.kind === "parameter" ? term.callee.resolution.decision.parameters[input.index] : null;
  if (input.kind === "parameter" && (held.arguments[input.index]?.kind !== "provided" || mapping?.kind !== "reference-argument"
    && mapping?.kind !== "argument" && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument" || mapping.passing !== "by-value")
    || input.kind === "receiver" && held.receiver === null || input.kind === "capture" && held.captures[input.index]?.index !== input.index)
    return { kind: "complete", value: false };
  return projectedInput(account, context, creator, source.value, need.path, mapping?.kind === "reference-argument" ? mapping.view : null,
    arena, null, summary, point.path);
}
