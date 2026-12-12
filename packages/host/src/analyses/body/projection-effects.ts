import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BoundProducerId, LocalId, LocalRef, NodeId, OriginsId, PlaceId, ProjectionPathId, TyId } from "../../ids/contract.js";
import { admitIntegerKey, boundProducerId, encodeKey, producerId, projectionPathId } from "../../ids/index.js";
import type { AppliedSummary, BoundProducer, CallFieldBindings, Origins, Producer, Projection, ProjectionPath, RelationalArena, Summary } from "../../ir-facts/contract.js";
import { admitSelectionIdentity, fieldProjectionIdentityData, projectCallFields } from "../../ir-facts/index.js";
import type { MirBody, MirLocal, MirOperand, MirPlace, MirStatement, MirTerminator } from "../../ir-mir/contract.js";
import { mirDispatchRoleOf, visitMirControlEdges, visitMirStorageExposures } from "../../ir-mir/index.js";
import type { ForOfStatement, Identifier, NewExpression, PropertyAccessExpression } from "../../ir-hir/contract.js";
import type { MemberSelection, TirSyntaxOccurrence, TypedPhase } from "../../ir-tir/contract.js";
import type { ReferenceArgumentView, SourceObjectField, TypeTerm } from "../../ir-types/contract.js";
import { optionalValueDomainOf, visitNativeSum } from "../../ir-types/index.js";
import type { IncomingValue } from "./calls.js";
import type { BodyRoundDeps, BodyRoundInput } from "./contract.js";
import { admitTupleProjection, bodyFrontier } from "./places.js";
import type { StorageSlot, StringSlot } from "./places.js";
import { selectedCallDecision, selectedOperandPresence, selectedSourceApplication } from "./source.js";
import { arrayDestination } from "./storage.js";
import type { AdmitOrigins, ValueOrigins } from "./values.js";
import { hasStaticProductSlots, projectOrigins, staticValueKind, valueKind } from "./values.js";

type ScalarProjection = Extract<Projection, { readonly kind: "field" | "element" | "index" }>;
type Call = Extract<MirTerminator, { readonly kind: "call" }>;
type CallFieldView = ReferenceArgumentView | "outside" | DataflowStop | null;
type ReferenceAllocation = Extract<MirTerminator, { readonly kind: "allocate-reference" }>;
type Yield = Extract<MirTerminator, { readonly kind: "yield" }>;
interface YieldInput {
  readonly kind: "yield-input";
  readonly site: Yield;
  readonly place: PlaceId;
  readonly channel: "sent" | "return";
  selected: TyId | null;
}
type Access = "read" | "write";
export type IncomingFamily = "field" | "array" | "field-and-array";
type IncomingRole = "parameter" | "capture" | "receiver";

type FieldValue = "scalar" | "scalar-optional" | "reference" | "reference-optional" | "write-only";

export function callFieldView(deps: BodyRoundDeps, operation: Call, role: IncomingRole, index: number): CallFieldView {
  if (role === "capture") {
    const capture = operation.callee.kind === "body" ? operation.callee.captures[index] : undefined;
    if (capture === undefined || capture.capture === null)
      return bodyFrontier("An applied field requires its actual selected capture.");
    return null;
  }
  if (role === "receiver") return null;
  const mapping = selectedCallDecision(operation.callee)?.parameters[index];
  if (mapping?.kind !== "reference-argument" && mapping?.kind !== "argument" && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument" || mapping.passing !== "by-value")
    return bodyFrontier("An applied field requires its actual selected by-value argument.");
  if (mapping.kind === "sum-argument") {
    const paid = chargeWork(deps.account, 2);
    if (paid !== null) return paid;
    const arm = deps.typeOf(mapping.injection.alternative);
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    if (arm.kind !== "declared" && arm.kind !== "shape") return "outside";
  }
  return mapping.kind === "reference-argument" ? mapping.view : null;
}

export function referenceAlternatives<Value>(deps: BodyRoundDeps, storage: TypeTerm,
  select: (array: TyId | null, field: boolean) => Value | null): Value | null {
  if (storage.kind === "optional" && chargeWork(deps.account, 1) !== null) return null;
  const sum = storage.kind === "optional" ? deps.typeOf(storage.value) : storage;
  if (accountFailure(deps.account) !== null) return null;
  let selected: TyId | null = null;
  let field = false;
  const result = visitNativeSum(sum, id => deps.typeOf(id), work => chargeWork(deps.account, work) === null, (id, arm) => {
    if (arm.kind === "array") {
      if (selected !== null) return "unavailable";
      selected = id;
    } else if (arm.kind === "declared") field = true;
    return "continue";
  });
  return result === "reference-sum" ? select(selected, field) : null;
}

export function fieldHolding(kind: ReturnType<typeof valueKind>): ReturnType<typeof valueKind> {
  return kind === "callable" || kind === "array-reference" ? "reference" : kind;
}

export function trackedFieldHolding(kind: ReturnType<typeof fieldHolding>): kind is "primitive" | "primitive-optional" | "reference" | "reference-optional" {
  return kind === "primitive" || kind === "primitive-optional" || kind === "reference" || kind === "reference-optional";
}

type HeldProjection = { readonly holder: LocalId } &
  (Exclude<ScalarProjection, { readonly kind: "field" }> &
    ({ readonly value: "origin-free" | "absence" | "inline-scalar" | StringSlot } | { readonly value: "origin-free-product"; readonly absentSlots: ReadonlySet<TyId> })
    | { readonly kind: "in-place-field"; readonly value: "inline-scalar" }
    | Extract<ScalarProjection, { readonly kind: "field" }> & {
        readonly value: FieldValue; readonly sourceReference: boolean; readonly initializes?: true
      });
type ReceiverProducer = LocalRef | NodeId | PropertyAccessExpression<TypedPhase> | Identifier<TypedPhase>
  | ForOfStatement<TypedPhase> | NewExpression<TypedPhase>;

function sameReceiver(previous: ReceiverProducer, current: ReceiverProducer): boolean {
  if (previous === current) return true;
  if (typeof previous === "number" || typeof current === "number") return false;
  if ("kind" in previous) return false;
  return !("kind" in current) && previous.body === current.body && previous.local === current.local;
}

interface OptionalValue {
  readonly statement: MirStatement;
  readonly operand: MirOperand;
}

interface ReferenceCopy {
  readonly statement: Extract<MirStatement, { readonly kind: "assign" }>;
  readonly value: "reference" | "reference-optional";
}

export interface HeldProjections {
  readonly needsReferenceEffects: boolean;
  readonly writtenHolding: ((place: PlaceId, member: MemberSelection, storage: TyId) => DataflowResult<"reference" | "reference-optional" | null>) | null;
  readonly references: ReadonlyMap<LocalId, "reference" | "reference-optional">;
  readonly resultOf: ((local: LocalId) => NodeId | null) | null;
  readonly places: ReadonlyMap<PlaceId, HeldProjection>;
  readonly keySlots: Map<PlaceId, StorageSlot> | null;
  readonly includesAbsence: boolean;
  readonly optionalValues: ReadonlyMap<LocalId, OptionalValue> | null;
  readonly refined: ReadonlyMap<PlaceId, LocalId> | null;
  readonly saved: ReadonlyMap<LocalId, PlaceId> | null;
  readonly copies: ReadonlyMap<LocalId, ReferenceCopy> | null;
  readonly caught: boolean;
}

type ReferenceDestination = MirStatement | Call | ReferenceAllocation | Yield | "control" | "exposure";

function visitReferenceDestinations(body: MirBody, account: DataflowAccount,
  visit: (local: LocalId, destination: ReferenceDestination, place: PlaceId, channel: YieldInput["channel"] | null) => DataflowStop | null): DataflowStop | null {
  const observe = (initial: PlaceId, destination: ReferenceDestination, channel: YieldInput["channel"] | null = null): DataflowStop | null => {
    let place = initial;
    for (;;) {
      const base = body.places[place]?.base;
      if (base?.kind === "local") return visit(base.local, destination, initial, channel);
      if (base?.kind !== "checked" || base.projection.kind !== "refined" || base.place >= place)
        return null;
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      place = base.place;
    }
  };
  for (let position = 0; position < body.blocks.length; position += 1) {
    const enter = chargeWork(account, 1);
    if (enter !== null) return enter;
    const block = body.blocks[position];
    if (block === undefined) return bodyFrontier("A saved projected value requires its actual dense block inventory.");
    for (let position = 0; position < block.statements.length; position += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const statement = block.statements[position];
      if (statement === undefined) return bodyFrontier("A saved projected value requires its actual dense statement inventory.");
      const place = statement.kind === "assign" ? statement.place
        : statement.kind === "array-finish" ? arrayDestination(body, statement.start) : null;
      if (place === null) continue;
      const stopped = observe(place, statement);
      if (stopped !== null) return stopped;
    }
    const terminator = block.terminator;
    const edges = visitMirControlEdges(terminator, {
      kind: "edges", admit: () => chargeWork(account, 1),
      visit: (role, _target, destination) => {
        if (destination === null) return null;
        if (terminator.kind === "yield" && (role === "resume" || role === "suspension-return"))
          return observe(destination, terminator, role === "resume" ? "sent" : "return");
        return observe(destination, role === "normal" && (terminator.kind === "call" || terminator.kind === "allocate-reference")
          && terminator.destination === destination ? terminator : "control");
      },
    });
    if (edges !== null) return edges;
  }
  return visitMirStorageExposures(body, {
    admit: () => chargeWork(account, 1), address: place => observe(place, "exposure"),
    capture: value => value.capture === "captured-value" ? null : observe(value.place, "exposure"),
  });
}

function verifyReferenceCopies(body: MirBody, copies: ReadonlyMap<LocalId, ReferenceCopy>, account: DataflowAccount): DataflowStop | null {
  return visitReferenceDestinations(body, account, (local, destination) => {
    const copy = copies.get(local);
    if (copy === undefined || destination === copy.statement) return null;
    if (destination === "exposure") return bodyFrontier("A saved projected value cannot lend its temporary storage.");
    if (destination === "control" || destination.kind === "call" || destination.kind === "allocate-reference" || destination.kind === "yield")
      return bodyFrontier("A control result cannot replace a saved projected value.");
    return bodyFrontier("A saved projected value has only its actual copy as producer.");
  });
}

type ReferenceProducer = ReferenceCopy["statement"] | Call | ReferenceAllocation | YieldInput;
interface CopiedInputs {
  readonly kind: "copied-inputs";
  readonly copies: ReferenceCopy["statement"][];
}
export type LocalReferenceProducers = ReadonlyMap<LocalId, ReferenceProducer | CopiedInputs | null>;

export function referenceTransferKind(value: Extract<ReferenceCopy["statement"]["value"], { readonly kind: "convert" }>,
  to: TyId): "string-reference-view" | "optional-reference-view" | "nominal-reference-view" | "readonly" | "callable" | "optional-injection" | "native-sum" | null {
  if (value.to !== to) return null;
  const selected = value.operation.decision;
  if (selected.kind !== "selected" || selected.execution.kind !== "pure") return null;
  const { operation } = selected;
  if (operation.kind === "native-sum-projection") return operation.to === to ? "native-sum" : null;
  if (operation.kind !== "conversion" || operation.to !== to) return null;
  const { embedding } = operation;
  if (embedding.kind === "native-sum") return embedding.injection.to === to ? "native-sum" : null;
  if (embedding.kind !== "conversion" || embedding.check.kind !== "none") return null;
  const { conversion } = embedding;
  if (conversion === "native-sum-transfer") return "native-sum";
  return conversion === "string-reference-view" || conversion === "optional-reference-view" || conversion === "nominal-reference-view"
    || conversion === "readonly" || conversion === "callable" || conversion === "optional-injection" ? conversion : null;
}

export function objectReferenceOperand(value: ReferenceCopy["statement"]["value"], to: TyId): MirOperand | null {
  if (value.kind !== "convert") return null;
  const kind = referenceTransferKind(value, to);
  return kind === "string-reference-view" || kind === "nominal-reference-view" || kind === "readonly" || kind === "optional-reference-view"
    || kind === "native-sum" && value.operation.decision.operation.kind === "native-sum-projection" ? value.operand : null;
}

export function caughtValueKind(deps: BodyRoundDeps, input: BodyRoundInput, local: MirLocal): "reference" | null | DataflowStop {
  const admit = chargeWork(deps.account, 2);
  if (admit !== null) return admit;
  const { source, storage } = local;
  const selected = source?.body === input.tir.body ? input.tir.locals[source.local] : undefined;
  const type = deps.typeOf(storage);
  const stopped = accountFailure(deps.account);
  if (stopped !== null) return stopped;
  return local.role.kind === "exception" && local.mode === "local" && selected?.role === "catch"
    && selected.storage === storage && type.kind === "intrinsic" && type.intrinsic === "unknown" ? "reference" : null;
}

export function localReferenceProducers(body: MirBody, account: DataflowAccount): DataflowResult<LocalReferenceProducers> {
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const producers = new Map<LocalId, ReferenceProducer | CopiedInputs | null>();
  const stopped = visitReferenceDestinations(body, account, (id, destination, place, channel) => {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const local = body.locals[id];
    if (local?.id !== id || local.role.kind !== "temporary" || local.mode !== "local" || local.source !== null) return null;
    const previous = producers.get(id);
    if (previous === null) return null;
    const assignment = typeof destination !== "string" && destination.kind === "assign" ? destination : null;
    const copied = assignment?.value.kind === "use";
    if (previous === undefined) {
      const growth = chargeResultEntries(account, 1);
      if (growth !== null) return growth;
      if (typeof destination !== "string" && destination.kind === "yield" && channel !== null) {
        const retain = chargeWork(account, 5) ?? chargeResultEntries(account, 1);
        if (retain !== null) return retain;
        producers.set(id, { kind: "yield-input", site: destination, place, channel, selected: null });
        return null;
      }
    }
    if (copied && previous !== undefined && assignment !== null) {
      if (previous.kind === "copied-inputs") {
        const grow = chargeResultEntries(account, 1);
        if (grow !== null) return grow;
        previous.copies.push(assignment);
        return null;
      }
      if (previous.kind === "assign" && previous.value.kind === "use") {
        const grow = chargeWork(account, 2) ?? chargeResultEntries(account, 4);
        if (grow !== null) return grow;
        producers.set(id, { kind: "copied-inputs", copies: [previous, assignment] });
        return null;
      }
    }
    const producer = previous === undefined && typeof destination !== "string" && (destination.kind === "call" || destination.kind === "allocate-reference"
      || destination.kind === "assign" && (copied
        || objectReferenceOperand(destination.value, local.storage)?.kind === "place"))
      ? destination : null;
    producers.set(id, producer);
    return null;
  });
  return stopped ?? { kind: "complete", value: producers };
}

type LocalHolding = ReferenceCopy["value"] | "handle" | "opaque-input";

function copyPlace(input: BodyRoundInput, copy: ReferenceCopy["statement"], local: MirLocal): MirPlace | null {
  if (copy.tir.body !== input.tir.body || copy.value.kind !== "use" || copy.value.operand.kind !== "place") return null;
  const sink = input.mir.places[copy.place];
  const from = input.mir.places[copy.value.operand.place];
  if (sink?.base.kind !== "local" || sink.base.local !== local.id || sink.storage !== local.storage
    || from?.storage !== local.storage) return null;
  return from;
}

function copyLocal(input: BodyRoundInput, from: MirPlace | null): MirLocal | null {
  if (from?.base.kind !== "local") return null;
  const earlier = input.mir.locals[from.base.local];
  return earlier?.id === from.base.local && earlier.storage === from.storage ? earlier : null;
}

function copyStatic(deps: BodyRoundDeps, from: MirPlace): DataflowResult<LocalHolding | null> {
  const kind = staticValueKind(deps, from.storage);
  return accountFailure(deps.account) ?? { kind: "complete", value: kind === "reference" || kind === "reference-optional" ? kind : null };
}

export function localReferenceProducerKind(deps: BodyRoundDeps, input: BodyRoundInput,
  source: () => DataflowResult<ReadonlyMap<NodeId, TirSyntaxOccurrence>>,
  statement: ReferenceProducer | CopiedInputs | null | undefined, local: MirLocal, inventory: LocalReferenceProducers): DataflowResult<LocalHolding | null> {
  const { account } = deps;
  const prior = accountFailure(account);
  if (prior !== null) return prior;
  let start = statement;
  let destination = local;
  if (start?.kind === "assign" && start.value.kind === "use") {
    const read = chargeWork(account, 4);
    if (read !== null) return read;
    const from = copyPlace(input, start, local);
    if (from?.base.kind === "static") return copyStatic(deps, from);
    const earlier = copyLocal(input, from);
    if (earlier === null) return { kind: "complete", value: null };
    if (earlier.role.kind !== "temporary" || earlier.mode !== "local" || earlier.source !== null)
      return sourceCopyHolding(deps, input, source, start, earlier);
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    destination = earlier;
    start = inventory.get(earlier.id);
  }
  if (start?.kind !== "copied-inputs" && !(start?.kind === "assign" && start.value.kind === "use"))
    return singleProducerKind(deps, input, source, start, destination);
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 5);
  if (setup !== null) return setup;
  const active = new Set<LocalId>([destination.id]);
  const done = new Set<LocalId>();
  const pending: { local: MirLocal; inputs: CopiedInputs | ReferenceCopy["statement"]; next: number }[] =
    [{ local: destination, inputs: start, next: 0 }];
  let holding: LocalHolding | null = null;
  let includesAbsence = false;
  while (pending.length !== 0) {
    const read = chargeWork(account, 3);
    if (read !== null) return read;
    const frame = pending[pending.length - 1];
    if (frame === undefined) return bodyFrontier("A storage copy retains its outstanding input.");
    const choices = frame.inputs.kind === "copied-inputs" ? frame.inputs.copies : null;
    if (frame.next >= (choices === null ? 1 : choices.length)) {
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return keep;
      pending.pop();
      active.delete(frame.local.id);
      done.add(frame.local.id);
      continue;
    }
    const take = chargeWork(account, 6);
    if (take !== null) return take;
    const copy = frame.inputs.kind === "assign" ? frame.inputs : choices?.[frame.next];
    frame.next++;
    if (copy === undefined) return { kind: "complete", value: null };
    if (copy.value.kind === "use" && copy.value.operand.kind === "constant") {
      const target = input.mir.places[copy.place];
      const constant = input.mir.constants[copy.value.operand.constant];
      if (copy.tir.body !== input.tir.body || target?.base.kind !== "local" || target.base.local !== frame.local.id
        || target.storage !== frame.local.storage || constant?.type !== frame.local.storage
        || constant.value.kind !== "literal" || constant.value.value.kind !== "absence")
        return { kind: "complete", value: null };
      includesAbsence = true;
      continue;
    }
    const from = copyPlace(input, copy, frame.local);
    let selected: DataflowResult<LocalHolding | null>;
    if (from?.base.kind === "static") selected = copyStatic(deps, from);
    else {
      const earlier = copyLocal(input, from);
      if (earlier === null) return { kind: "complete", value: null };
      if (earlier.role.kind === "temporary" && earlier.mode === "local" && earlier.source === null) {
        const edge = chargeWork(account, 3);
        if (edge !== null) return edge;
        if (active.has(earlier.id)) return { kind: "complete", value: null };
        if (done.has(earlier.id)) continue;
        const previous = inventory.get(earlier.id);
        if (previous?.kind === "copied-inputs" || previous?.kind === "assign" && previous.value.kind === "use") {
          const grow = chargeResultEntries(account, 3);
          if (grow !== null) return grow;
          active.add(earlier.id);
          pending.push({ local: earlier, inputs: previous, next: 0 });
          continue;
        }
        selected = singleProducerKind(deps, input, source, previous, earlier);
        if (selected.kind !== "complete") return selected;
        const keep = chargeResultEntries(account, 1);
        if (keep !== null) return keep;
        done.add(earlier.id);
      } else selected = sourceCopyHolding(deps, input, source, copy, earlier);
    }
    if (selected.kind !== "complete") return selected;
    if (selected.value === null || holding !== null && selected.value !== holding) return { kind: "complete", value: null };
    holding = selected.value;
  }
  return { kind: "complete", value: includesAbsence && holding !== "reference-optional" ? null : holding };
}

function singleProducerKind(deps: BodyRoundDeps, input: BodyRoundInput,
  source: () => DataflowResult<ReadonlyMap<NodeId, TirSyntaxOccurrence>>,
  statement: ReferenceProducer | null | undefined, local: MirLocal): DataflowResult<ReferenceCopy["value"] | "handle" | "opaque-input" | null> {
  const { account } = deps;
  const prior = accountFailure(account);
  if (prior !== null) return prior;
  if (statement?.kind === "yield-input") {
    const fields = chargeWork(account, 5);
    if (fields !== null) return fields;
    const at = statement.site.tir;
    const place = input.mir.places[statement.place];
    if (at.body !== input.tir.body || !input.tir.generator || place?.base.kind !== "local" || place.base.local !== local.id
      || place.storage !== local.storage) return { kind: "complete", value: null };
    const storage = deps.typeOf(local.storage);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    if (storage.kind !== "intrinsic" || storage.intrinsic !== "unknown" && storage.intrinsic !== "any")
      return { kind: "complete", value: null };
    const ready = source();
    if (ready.kind !== "complete") return ready;
    const qualified = chargeWork(account, 4);
    if (qualified !== null) return qualified;
    const node = ready.value.get(at.node);
    const outcome = node?.kind === "YieldExpression" && node.asteriskToken === null ? node.tsonic.protocol : null;
    const protocol = outcome?.kind === "decided" && outcome.decision.kind === "yield" ? outcome.decision : null;
    if (protocol === null || protocol.sent !== input.tir.sent || protocol.completion !== input.tir.completion
      || (statement.channel === "sent" ? protocol.sent : protocol.completion) !== local.storage) return { kind: "complete", value: null };
    statement.selected = local.storage;
    return { kind: "complete", value: "opaque-input" };
  }
  if (statement == null || statement.tir.body !== input.tir.body) return { kind: "complete", value: null };
  if (statement.kind === "allocate-reference") {
    const fields = chargeWork(account, 4);
    if (fields !== null) return fields;
    const place = input.mir.places[statement.destination];
    if (place?.base.kind !== "local" || place.base.local !== local.id || place.storage !== local.storage)
      return { kind: "complete", value: null };
    const ready = source();
    if (ready.kind !== "complete") return ready;
    const node = ready.value.get(statement.tir.node);
    if (statement.formation === "literal" && node?.kind === "ObjectLiteralExpression" && node.tsonic.role === "value" && node.tsonic.construction.kind === "decided") {
      const { decision } = node.tsonic.construction.decision;
      return { kind: "complete", value: decision.execution.kind === "object-initialization" && decision.result === local.storage ? "reference" : null };
    }
    const plan = statement.formation === "class" && node?.kind === "NewExpression" && "classConstruction" in node.tsonic ? node.tsonic.classConstruction : null;
    return { kind: "complete", value: plan?.decision.execution.kind === "allocation" && plan.receiver.storage === local.storage
      ? "reference" : null };
  }
  if (statement.kind === "call") {
    const fields = chargeWork(account, 4);
    if (fields !== null) return fields;
    if (statement.destination === null) return { kind: "complete", value: null };
    const place = input.mir.places[statement.destination];
    if (place?.base.kind !== "local" || place.base.local !== local.id || place.storage !== local.storage)
      return { kind: "complete", value: null };
    if (statement.callee.kind !== "direct") {
      const callee = statement.callee;
      if (callee.kind === "indirect") {
        const paid = chargeWork(account, 3);
        if (paid !== null) return paid;
        const ready = source();
        if (ready.kind !== "complete") return ready;
        const node = ready.value.get(statement.tir.node);
        const application = node?.kind === "CallExpression" ? selectedSourceApplication(node) : null;
        if (node?.kind !== "CallExpression" || application === null || !("kind" in application) || application.kind !== "indirect"
          || application.callee !== callee.resolution || application.callee.operand !== node.expression.id) return { kind: "complete", value: null };
        const signatureRead = chargeWork(account, 1);
        if (signatureRead !== null) return signatureRead;
        const { completion, result } = callee.resolution.decision;
        const signature = deps.signatureOf(completion.signature);
        const stopped = accountFailure(account);
        if (stopped !== null) return stopped;
        return signature.id !== completion.signature || signature.kind !== "call" || signature.receiver !== null
          || signature.result !== result || result !== local.storage ? { kind: "complete", value: null }
          : deps.sourceNominalHoldingOf(account, result);
      }
      if (callee.kind === "structural-property") {
        const paid = chargeWork(account, 3);
        if (paid !== null) return paid;
        if (callee.role !== "getter" || statement.receiver === null || statement.arguments.length !== 0) return { kind: "complete", value: null };
        const ready = source();
        if (ready.kind !== "complete") return ready;
        const node = ready.value.get(statement.tir.node);
        const access = (node?.kind === "PropertyAccessExpression" || node?.kind === "ElementAccessExpression")
          && node.tsonic.role === "value" && "selection" in node.tsonic ? node.tsonic.selection : null;
        const read = access?.kind === "decided" ? access.decision.decision : null;
        if (read?.location.kind !== "structural-property" || read.read !== local.storage
          || read.key.kind !== "text" || read.key.value !== callee.name) return { kind: "complete", value: null };
        const keep = chargeResultEntries(account, 1);
        return keep ?? deps.sourceNominalHoldingOf(account, read.read);
      }
      if (callee.kind === "accessor" && callee.endpoint.role === "api-signature") {
        const paid = chargeWork(account, 5);
        if (paid !== null) return paid;
        if (callee.role !== "getter" || statement.arguments.length !== 0) return { kind: "complete", value: null };
        const target = deps.declaredAt(statement.tir, "getter");
        const stopped = accountFailure(account);
        if (stopped !== null) return stopped;
        if (target === null || target.execution.provided !== 0 || target.execution.request.endpoint !== "api-signature"
          || target.execution.request.definition !== callee.endpoint.declaration) return { kind: "complete", value: null };
        const keep = chargeResultEntries(account, 2);
        return keep ?? deps.sourceCallResultOf(account, { dispatched: { target, signature: callee.application.signature }, result: local.storage });
      }
      const role = mirDispatchRoleOf(statement.callee);
      if (role === null) return { kind: "complete", value: null };
      const paid = chargeWork(account, 2);
      if (paid !== null) return paid;
      const reached = deps.dispatchAt(statement.tir, role);
      if (reached.kind !== "complete" || reached.value === null) return reached.kind === "complete" ? { kind: "complete", value: null } : reached;
      const keep = chargeResultEntries(account, 1);
      return keep ?? deps.sourceCallResultOf(account, { dispatched: reached.value, result: local.storage });
    }
    const ready = source();
    if (ready.kind !== "complete") return ready;
    const node = ready.value.get(statement.tir.node);
    const callee = node?.kind === "CallExpression" ? selectedSourceApplication(node)?.callee : undefined;
    if (callee === undefined || callee !== statement.callee.resolution || callee.decision.result !== local.storage)
      return { kind: "complete", value: null };
    return deps.sourceCallResultOf(account, callee);
  }
  const converted = objectReferenceOperand(statement.value, local.storage);
  if (converted?.kind === "place") {
    const fields = chargeWork(account, 5);
    if (fields !== null) return fields;
    const place = input.mir.places[statement.place];
    const operand = input.mir.places[converted.place];
    const operation = statement.value.kind === "convert" ? statement.value.operation.decision.operation : null;
    if (operand === undefined
      || operation?.kind !== "conversion" && operation?.kind !== "native-sum-projection" || operand.storage !== operation.from
      || place?.base.kind !== "local" || place.base.local !== local.id || place.storage !== local.storage)
      return { kind: "complete", value: null };
    if (operation.kind === "native-sum-projection") return deps.sourceNominalHoldingOf(account, local.storage);
    if (operation.embedding.kind === "conversion" && (operation.embedding.conversion === "string-reference-view" || operation.embedding.conversion === "readonly"))
      return { kind: "complete", value: "reference" };
    if (operation.embedding.kind === "conversion" && operation.embedding.conversion === "optional-reference-view") {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      const storage = deps.typeOf(operand.storage);
      const cut = accountFailure(account);
      return cut ?? { kind: "complete", value: storage.kind === "optional" && storage.value === local.storage ? "reference-optional" : null };
    }
    return { kind: "complete", value: deps.nativeFacts.nominalReferenceView === "preserve-reference" ? "reference" : null };
  }
  return { kind: "complete", value: null };
}

function sourceCopyHolding(deps: BodyRoundDeps, input: BodyRoundInput, source: () => DataflowResult<ReadonlyMap<NodeId, TirSyntaxOccurrence>>,
  statement: ReferenceCopy["statement"], earlier: MirLocal): DataflowResult<LocalHolding | null> {
  const { account } = deps;
  if (earlier.source === null
    || !(earlier.role.kind === "parameter" && earlier.mode === "by-value" || earlier.role.kind === "user" && earlier.mode === "local"
      || earlier.role.kind === "capture" && (earlier.mode === "captured-value" || earlier.mode === "captured-location")
      || earlier.role.kind === "exception"))
    return { kind: "complete", value: null };
  const ready = source();
  if (ready.kind !== "complete") return ready;
  const occurrence = ready.value.get(statement.tir.node);
  if (occurrence?.kind !== "Identifier" || occurrence.tsonic.role !== "value" || occurrence.tsonic.type !== earlier.storage
    || occurrence.tsonic.narrowing !== null || occurrence.tsonic.resolution.kind !== "local") return { kind: "complete", value: null };
  const binding = occurrence.tsonic.resolution.local;
  const identity = chargeWork(account, 1 + binding.body.length + earlier.source.body.length);
  if (identity !== null) return identity;
  if (binding.body !== earlier.source.body || binding.local !== earlier.source.local) return { kind: "complete", value: null };
  if (earlier.role.kind !== "exception") return deps.sourceObjectHolding(account, input.execution.instance, earlier.source, earlier.storage);
  const caught = caughtValueKind(deps, input, earlier);
  return caught !== null && typeof caught !== "string" ? caught : { kind: "complete", value: caught };
}

function fieldSelection(place: MirPlace, node: TirSyntaxOccurrence | undefined): MemberSelection {
  const base = place.base;
  if (base.kind === "place" && base.projection.kind === "field" && node?.kind === "BindingElement" && node.tsonic.role === "field-binding") {
    const field = node.tsonic.field;
    if (field.decision.location.kind !== "data" || field.decision.location.receiver !== "by-reference"
      || field.decision.location.check.kind !== "none" || field.decision.read !== place.storage
      || field.decision.primary !== base.projection.member.decision.primary)
      return bodyFrontier("A binding retains its actual selected reference-held field read.");
    return field;
  }
  if (base.kind !== "place" || base.projection.kind !== "field"
    || node?.kind !== "PropertyAccessExpression" && node?.kind !== "ElementAccessExpression"
    || node.tsonic.role !== "value" && node.tsonic.role !== "assignment-target")
    return bodyFrontier("A field retains its actual selected receiver syntax.");
  const payload = node.tsonic;
  const selection = "selection" in payload ? payload.selection : null;
  const writing = payload.role === "assignment-target";
  if (selection?.kind !== "decided" || selection.decision.decision.location.kind !== "data"
    || selection.decision.decision.location.check.kind !== "none"
    || (writing ? selection.decision.decision.write : selection.decision.decision.read) !== place.storage
    || writing && (payload.access.storage !== place.storage || payload.access.kind === "read-write" && selection.decision.decision.read !== payload.access.read)
    || selection.decision.decision.primary !== base.projection.member.decision.primary)
    return bodyFrontier("A scalar field access requires its actual selected data field.");
  return selection.decision;
}

export function heldProjections(deps: BodyRoundDeps, input: BodyRoundInput, source: ReadonlyMap<NodeId, TirSyntaxOccurrence>,
  projections: readonly MirPlace[], views: readonly MirPlace[] | null, tupleSlots: readonly MirPlace[] | null): DataflowResult<HeldProjections> {
  const { account } = deps;
  const { mir, tir } = input;
  const start = chargeWork(account, 1) ?? chargeResultEntries(account, 4);
  if (start !== null) return start;
  let keySlots: Map<PlaceId, StorageSlot> | null = null;
  const places = new Map<PlaceId, HeldProjection>();
  const holders = new Map<LocalId, ReceiverProducer>();
  const references = new Map<LocalId, "reference" | "reference-optional">();
  let includesAbsence = false;
  let hasWriteOnly = false;
  let heldTuple = false;
  let inlineCount = 0;
  let hasResult = false;
  let fields: ((node: NodeId) => DataflowResult<SourceObjectField | null>) | null = null;
  const checkedHolding = (node: NodeId, member: MemberSelection, storage: TyId): DataflowResult<"reference" | "reference-optional" | null> => {
    if (fields === null) {
      const prepared = deps.sourceObjectFields(account, tir.body);
      if (prepared.kind !== "complete") return prepared;
      fields = prepared.value;
    }
    const proof = fields(node);
    if (proof.kind !== "complete") return proof;
    const field = proof.value;
    if (field === null || field.field !== member.decision.primary || field.occurrence.body !== tir.body || field.occurrence.node !== node
      || (field.presence?.storage ?? field.requiredReference) !== storage) return { kind: "complete", value: null };
    return { kind: "complete", value: field.presence === null ? "reference" : "reference-optional" };
  };
  for (let position = 0; position < projections.length; position += 1) {
    const admission = chargeWork(account, 4);
    if (admission !== null) return admission;
    const place = projections[position];
    if (place === undefined) return bodyFrontier("An admitted projection inventory is dense.");
    const base = place.base;
    if (base.kind !== "place" && base.kind !== "checked" || base.tir.body !== tir.body)
      return bodyFrontier("BodyAnalysis requires the actual selected projection or static-cell producer for this place.");
    const node = source.get(base.tir.node);
    if (base.kind === "place" && base.projection.kind === "initialization-field" && base.projection.placement === "formal") {
      const paid = chargeWork(account, 4);
      if (paid !== null) return paid;
      const parent = mir.places[base.place];
      const holder = parent?.base.kind === "local" ? mir.locals[parent.base.local] : undefined;
      const field = base.projection.field;
      if (node?.kind !== "Parameter") return bodyFrontier("A parameter field store retains its actual formal.");
      const { tsonic: formal, name } = node;
      if (formal.receiverField === undefined || name.kind !== "Identifier"
        || field.node !== node.id || field.owner !== formal.declaration || formal.storage !== place.storage
        || holder?.role.kind !== "receiver" || tir.receiver?.storage !== parent?.storage || tir.bindings.kind !== "instantiated")
        return bodyFrontier("A parameter field store retains its actual formal and selected physical constructor receiver.");
      let value = fieldHolding(valueKind(deps, place.storage));
      const stop = accountFailure(account);
      if (stop !== null) return stop;
      if (value === null && formal.local !== null && formal.local.body === tir.body) {
        const holding = deps.sourceObjectHolding(account, input.execution.instance, formal.local, place.storage);
        if (holding.kind !== "complete") return holding;
        value = holding.value;
      }
      if (!trackedFieldHolding(value))
        return bodyFrontier("A parameter field store needs its actual selected value representation.");
      const spelling = name.text;
      const retained = chargeWork(account, spelling.length + field.owner.length) ?? chargeResultEntries(account, 12);
      if (retained !== null) return retained;
      const member: MemberSelection = {
        decision: { key: { kind: "text", value: spelling }, primary: field.owner,
          origins: [{ kind: "declared", declaration: field.owner }], selectedDeclarations: [field.owner],
          bindings: tir.bindings.bindings, location: { kind: "data", receiver: "by-reference", check: { kind: "none" } },
          read: null, write: place.storage, getter: null, setter: null },
        getter: null, setter: null,
      };
      const holding = value === "primitive" ? "scalar" : value === "primitive-optional" ? "scalar-optional" : value;
      places.set(place.id, { holder: holder.id, kind: "field", member, value: holding, sourceReference: false, initializes: true });
      includesAbsence ||= holding === "scalar-optional" || holding === "reference-optional";
      references.set(holder.id, "reference");
      continue;
    }
    const index = base.kind === "checked" && base.projection.kind === "index" ? base.projection.operand : null;
    let member: MemberSelection | null = null;
    let constant: bigint | null = null;
    let inline = false;
    let iteratorReceiver: ForOfStatement<TypedPhase> | null = null;
    if (index === null && node?.kind === "ForOfStatement" && node.tsonic.role === "iterator"
      && base.kind === "place" && base.projection.kind === "field") {
      const fields = node.tsonic.calls.reads;
      const parent = mir.places[base.place];
      const selected = base.projection.member;
      for (let position = 0; position < fields.length; position += 1) {
        const paid = chargeWork(account, 1);
        if (paid !== null) return paid;
        const field = fields[position];
        if (field?.kind !== "field" || field.field !== selected) continue;
        const row = chargeWork(account, 2);
        if (row !== null) return row;
        if (node.tsonic.results[field.arm]?.type !== parent?.storage || selected.decision.read !== place.storage)
          return bodyFrontier("An iterator field needs its selected next-result arm and actual read type.");
        member = selected;
        iteratorReceiver = node;
        break;
      }
      if (iteratorReceiver === null) return bodyFrontier("An iterator field needs its actual selected result member.");
    } else if (index === null) member = fieldSelection(place, node);
    else {
      const prepared = chargeWork(account, 3);
      if (prepared !== null) return prepared;
      const payload = node?.kind === "ElementAccessExpression" ? node.tsonic : null;
      const keys = node?.kind === "ForInStatement" && node.tsonic.role === "property-keys" ? node.tsonic : null;
      const iteration = keys ?? (node?.kind === "ForOfStatement" && node.tsonic.role === "indexed" ? node.tsonic : null);
      const selected = iteration?.index ?? (payload !== null && "index" in payload ? payload.index : null);
      inline = selected?.carrier === "fixed-array" && selected.holding === "in-place";
      if (selected == null || selected.carrier === "tuple" || !inline && selected.holding !== "by-reference" || (iteration !== null || payload?.role === "value" ? selected.read : selected.write) !== place.storage
        || mir.places[base.place]?.storage !== selected.receiver)
        return bodyFrontier("An element access requires its actual selected storage, holding and checked array.");
      if (keys !== null) {
        const retained = chargeWork(account, 2) ?? chargeResultEntries(account, keySlots === null ? 3 : 2);
        if (retained !== null) return retained;
        const receiver = mir.places[base.place]?.base;
        if (receiver?.kind !== "local" || mir.locals[receiver.local]?.role.kind !== "temporary")
          return bodyFrontier("A property-key projection uses its private immutable sequence.");
        (keySlots ??= new Map()).set(place.id, { kind: "string", root: receiver.local, at: base.tir, optional: false, origins: null });
        continue;
      }
      const value = index.kind === "constant" ? mir.constants[index.constant]?.value : undefined;
      const literal = value?.kind === "literal" ? value.value : undefined;
      if (literal?.kind === "bigint") constant = literal.value;
      else if (literal?.kind === "number" && literal.value.denominator === 1n) constant = literal.value.numerator;
    }
    if (node?.kind !== "PropertyAccessExpression" && node?.kind !== "ElementAccessExpression" && node?.kind !== "BindingElement"
      && node?.kind !== "ForOfStatement")
      return bodyFrontier("A held projection retains its actual selected receiver syntax.");
    const storageKind = valueKind(deps, place.storage);
    const kind = member === null ? storageKind : fieldHolding(storageKind);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    const originFree = kind === "primitive" || index !== null && hasStaticProductSlots(kind);
    const optional = member !== null && kind === "primitive-optional";
    const named = node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression" && "selection" in node.tsonic;
    const writeOnly = !originFree && !optional && member !== null && member.decision.read === null
      && named && node.tsonic.role === "assignment-target" && node.tsonic.access.kind === "write";
    let value: FieldValue = optional ? "scalar-optional" : writeOnly ? "write-only" : "scalar";
    let sourceReference = false;
    let stringRead = false;
    if (index !== null && !inline && kind === "reference" && node.kind === "ElementAccessExpression" && node.tsonic.role === "value") {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      stringRead = deps.typeOf(place.storage).kind === "string";
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
    }
    if (!originFree && !optional && !writeOnly && !stringRead) {
      const fieldRead = named && node.tsonic.role === "value"
        || node.kind === "BindingElement" && node.tsonic.role === "field-binding" || iteratorReceiver !== null;
      if (member !== null && fieldRead && (kind === "reference" || kind === "reference-optional")) {
        value = kind;
      } else {
        if (member === null || !named || node.tsonic.role !== "value")
          return bodyFrontier("A reference-held non-scalar projection requires its actual projected value Origins and cells.");
        const proof = checkedHolding(node.id, member, place.storage);
        if (proof.kind !== "complete") return proof;
        if (proof.value === null) return bodyFrontier("A reference field read needs its actual admitted reference-valued declaration.");
        value = proof.value;
        sourceReference = true;
      }
    }
    hasWriteOnly ||= writeOnly;
    includesAbsence ||= optional || value === "reference-optional";
    let receiver;
    if (iteratorReceiver !== null) receiver = null;
    else if (node.kind === "BindingElement") {
      const admission = chargeWork(account, 2);
      if (admission !== null) return admission;
      const pattern = node.parent === null ? undefined : source.get(node.parent);
      const declaration = pattern?.kind === "ObjectBindingPattern" && pattern.parent !== null ? source.get(pattern.parent) : undefined;
      if (declaration?.kind !== "VariableDeclaration" || declaration.name !== pattern || declaration.initializer === null)
        return bodyFrontier("A held binding projection retains its original evaluated source.");
      receiver = declaration.initializer;
    } else receiver = node.expression;
    while (receiver?.kind === "ParenthesizedExpression" || receiver?.kind === "NonNullExpression") {
      const cut = chargeWork(account, 1);
      if (cut !== null) return cut;
      receiver = receiver.expression;
    }
    const resolution = receiver?.kind === "Identifier" && receiver.tsonic.role === "value" ? receiver.tsonic.resolution : null;
    const receiverSource: ReceiverProducer | null = receiver === null ? iteratorReceiver : resolution?.kind === "local"
      ? receiver.kind === "Identifier" && receiver.tsonic.role === "value"
        && receiver.tsonic.narrowing !== null && receiver.tsonic.narrowing.kind !== "identity"
        ? receiver : resolution.local
      : receiver.kind === "CallExpression" && "application" in receiver.tsonic && receiver.tsonic.application.kind === "decided" ? receiver.id
      : receiver.kind === "NewExpression" && "classConstruction" in receiver.tsonic
        && receiver.tsonic.classConstruction.decision.execution.kind === "allocation" ? receiver
      : receiver.kind === "PropertyAccessExpression" && receiver.tsonic.role === "value" && receiver.tsonic.selection?.kind === "decided"
        ? receiver : null;
    const receiverPlace = mir.places[base.place];
    let holderBase = receiverPlace?.base;
    const guarded = node.kind === "PropertyAccessExpression" && node.questionDotToken !== null;
    const holding = guarded && holderBase?.kind === "checked" ? "reference-optional" : "reference";
    if (holderBase?.kind === "checked" && holderBase.projection.kind === "refined" && (guarded || "receiverCheck" in node.tsonic)) {
      const paid = chargeWork(account, 3);
      if (paid !== null) return paid;
      const original = mir.places[holderBase.place];
      const check = "receiverCheck" in node.tsonic ? node.tsonic.receiverCheck : null;
      if (holderBase.tir.node !== node.id || holderBase.tir.body !== tir.body || original === undefined
        || (guarded ? check !== null : check === null || original.storage !== check.source || receiverPlace?.storage !== check.result))
        return bodyFrontier("A field dereference retains its own evaluated optional receiver.");
      holderBase = original.base;
    }
    const holder = holderBase?.kind === "local" ? mir.locals[holderBase.local] : undefined;
    const inPlaceField = member?.decision.location.kind === "data" && member.decision.location.receiver === "in-place";
    if (inline || inPlaceField) {
      const admission = chargeWork(account, 4);
      if (admission !== null) return admission;
      if (kind !== "primitive" || resolution?.kind !== "local" || holder?.source?.body !== resolution.local.body ||
        holder.source.local !== resolution.local.local || resolution.local.body !== tir.body ||
        !(holder.role.kind === "parameter" && holder.mode === "by-value" || holder.role.kind === "user" && holder.mode === "local"))
        return bodyFrontier("An inline projection requires its actual local storage and native scalar value.");
      if (inPlaceField) {
        const holding = valueKind(deps, holder.storage);
        const stopped = accountFailure(account);
        if (stopped !== null) return stopped;
        if (holding !== "native-aggregate") return bodyFrontier("An in-place field requires its actual native aggregate cell.");
        const retained = chargeResultEntries(account, 2);
        if (retained !== null) return retained;
        places.set(place.id, { holder: holder.id, kind: "in-place-field", value: "inline-scalar" });
        inlineCount++;
        continue;
      }
      const carrier = deps.typeOf(holder.storage);
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
      if (carrier.kind !== "fixed-array" || carrier.element !== place.storage)
        return bodyFrontier("An inline element must match the actual fixed-array element type.");
      const holding = deps.carrierHoldingOf(account, carrier.kind);
      if (holding.kind !== "complete") return holding;
      if (holding.value !== "in-place") return bodyFrontier("An inline array requires its selected in-place holding.");
      const retained = chargeResultEntries(account, 2);
      if (retained !== null) return retained;
      places.set(place.id, constant === null ? { holder: holder.id, kind: "element", value: "inline-scalar" }
        : { holder: holder.id, kind: "index", constant, value: "inline-scalar" });
      inlineCount++;
      continue;
    }
    if (holder?.role.kind === "receiver") {
      const paid = chargeWork(account, 3);
      if (paid !== null) return paid;
      if (member === null || receiver?.kind !== "ThisKeyword" || !("role" in receiver.tsonic) || receiver.tsonic.role !== "receiver"
        || holder.mode !== "by-value" || holder.source !== null || holder.storage !== tir.receiver?.storage
        || holder.storage !== receiver.tsonic.type)
        return bodyFrontier("A lexical field place requires its actual class receiver.");
      const retained = chargeResultEntries(account, 3);
      if (retained !== null) return retained;
      places.set(place.id, { holder: holder.id, kind: "field", member, value, sourceReference });
      references.set(holder.id, "reference");
      continue;
    }
    const previous = holder === undefined ? undefined : holders.get(holder.id);
    if (receiverSource === null || holder?.role.kind !== "temporary" || holder.mode !== "local"
      || previous !== undefined && (!sameReceiver(previous, receiverSource) || references.get(holder.id) !== holding))
      return bodyFrontier("A projected receiver must borrow the actual checked reference through its stable held local.");
    const retained = chargeResultEntries(account, 4);
    if (retained !== null) return retained;
    if (member !== null) places.set(place.id, { holder: holder.id, kind: "field", member, value, sourceReference });
    else {
      const product = tupleSlots !== null && kind !== null && typeof kind === "object" ? kind : null;
      heldTuple ||= tupleSlots !== null && hasStaticProductSlots(kind);
      const extra = product === null ? null : chargeWork(account, 1);
      if (extra !== null) return extra;
      const id = holder.id;
      if (stringRead) {
        const paid = chargeResultEntries(account, 1);
        if (paid !== null) return paid;
        const slot: StringSlot = { kind: "string", root: id, at: base.tir, optional: false, origins: null };
        places.set(place.id, constant === null ? { holder: id, kind: "element", value: slot }
          : { holder: id, kind: "index", constant, value: slot });
      } else if (constant === null)
        places.set(place.id, product === null ? { holder: id, kind: "element", value: "origin-free" }
          : { holder: id, kind: "element", value: "origin-free-product", absentSlots: product.absentSlots });
      else
        places.set(place.id, product === null ? { holder: id, kind: "index", constant, value: "origin-free" }
          : { holder: id, kind: "index", constant, value: "origin-free-product", absentSlots: product.absentSlots });
    }
    holders.set(holder.id, receiverSource);
    hasResult ||= typeof receiverSource === "number" || iteratorReceiver !== null || receiver?.kind === "NewExpression";
    references.set(holder.id, holding);
  }
  if (inlineCount !== 0 && inlineCount === projections.length && views === null)
    return { kind: "complete", value: { needsReferenceEffects: false, writtenHolding: null, references, resultOf: null, places, keySlots, includesAbsence: false,
      optionalValues: null, refined: null, saved: null, copies: null, caught: false } };
  if (tupleSlots !== null && heldTuple) for (const slot of tupleSlots) {
    const paid = chargeWork(account, 1);
    if (paid !== null) return paid;
    const base = slot.base;
    if (base.kind !== "place" || base.projection.kind !== "element") return bodyFrontier("A tuple slot retains its actual element place.");
    const held = places.get(base.place);
    if (held === undefined) continue;
    const row = chargeWork(account, 3);
    if (row !== null) return row;
    const authored = base.tir.body === tir.body ? source.get(base.tir.node) : undefined;
    const parent = mir.places[base.place];
    if (held.kind === "field" || held.value === "absence" || parent?.id !== base.place || base.place >= slot.id
      || authored?.kind !== "BindingElement" || authored.tsonic.role !== "binding" && authored.tsonic.role !== "pattern")
      return bodyFrontier("An indexed tuple slot retains its actual binding and held in-place parent.");
    const proof = admitTupleProjection(deps, parent.storage, base.projection.index, slot.storage);
    if (proof !== null) return proof;
    const absence = held.value === "origin-free-product" && held.absentSlots.has(slot.storage);
    const retain = chargeResultEntries(account, absence ? 2 : 1);
    if (retain !== null) return retain;
    places.set(slot.id, absence ? { ...held, value: "absence" } : held);
    includesAbsence ||= absence;
  }
  let caught = false;
  let refined: Map<PlaceId, LocalId> | null = null;
  let saved: Map<LocalId, PlaceId> | null = null;
  if (views !== null) {
    const setup = chargeResultEntries(account, 2);
    if (setup !== null) return setup;
    refined = new Map();
    saved = new Map();
    for (const view of views) {
      const paid = chargeWork(account, 4);
      if (paid !== null) return paid;
      const base = view.base;
      const temporary = base.kind === "checked" ? mir.places[base.place] : undefined;
      const local = temporary?.base.kind === "local" ? mir.locals[temporary.base.local] : undefined;
      const node = base.kind === "checked" && base.tir.body === tir.body ? source.get(base.tir.node) : undefined;
      if (node?.kind === "CallExpression") {
        const read = chargeWork(account, 5);
        if (read !== null) return read;
        const search = "stringSearch" in node.tsonic;
        const check = selectedOperandPresence(node);
        if (check === undefined || local?.role.kind !== "temporary" || local.mode !== "local"
          || local.storage !== check.source || temporary?.storage !== check.source || view.storage !== check.result)
          return bodyFrontier(search ? "A native string search checks its evaluated optional receiver."
            : "An indirect invocation checks the evaluated optional callable held for that call.");
        const keep = chargeResultEntries(account, 1);
        if (keep !== null) return keep;
        refined.set(view.id, local.id);
        continue;
      }
      if (node?.kind === "BinaryExpression") {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const short = node.tsonic;
        if (short.role === "short-circuit" && short.selection.kind === "coalesce") {
          const carrier = chargeWork(account, 3);
          if (carrier !== null) return carrier;
          const left = node.left;
          const payload = left.tsonic;
          if (short.selection.disposition !== "dynamic" || short.selection.control !== left.id || short.selection.right !== node.right.id
            || local?.role.kind !== "temporary" || local.mode !== "local" || local.storage !== temporary?.storage
            || payload === null || !("convertedType" in payload) || payload.convertedType !== local.storage)
            return bodyFrontier("A coalesced reference retains the actual selected operands and saved optional cell.");
          const storage = deps.typeOf(local.storage);
          const cut = accountFailure(account);
          if (cut !== null) return cut;
          if (storage.kind !== "optional")
            return bodyFrontier("A coalesced reference retains the actual present carrier of its saved optional cell.");
          if (storage.value !== view.storage) {
            const domain = optionalValueDomainOf(storage, type => chargeWork(account, 1) === null ? deps.typeOf(type) : null,
              work => chargeWork(account, work) === null);
            const failure = accountFailure(account);
            if (failure !== null) return failure;
            if (domain.kind !== "optional-value" || domain.payload !== "string" || domain.storage !== view.storage)
              return bodyFrontier("A coalesced reference retains the actual present carrier of its saved optional cell.");
          }
          const keep = chargeResultEntries(account, 1);
          if (keep !== null) return keep;
          refined.set(view.id, local.id);
          continue;
        }
      }
      if (node?.kind === "PropertyAccessExpression" && node.questionDotToken !== null) {
        const admitted = chargeWork(account, 3);
        if (admitted !== null) return admitted;
        const payload = node.expression.tsonic;
        const read = node.tsonic;
        if (local?.role.kind !== "temporary" || local.mode !== "local" || temporary?.storage !== local.storage
          || payload === null || !("convertedType" in payload) || payload.convertedType !== local.storage)
          return bodyFrontier("A property guard retains its evaluated receiver.");
        if (read.role === "array-extent" || read.role === "string-extent") {
          const operation = chargeWork(account, 2);
          if (operation !== null) return operation;
          const selected = read.operation;
          const decision = selected.kind === "decided" ? selected.decision.decision : null;
          if (decision?.operation.kind !== read.role || decision.operands[0] !== view.storage)
            return bodyFrontier("A property guard retains its actual selected extent read.");
        } else if (read.role !== "value" || read.selection.kind !== "decided")
          return bodyFrontier("A property guard retains its selected member read.");
        const storage = deps.typeOf(local.storage);
        const cut = accountFailure(account);
        if (cut !== null) return cut;
        if (storage.kind !== "optional" || storage.value !== view.storage)
          return bodyFrontier("A property guard retains the present carrier of its evaluated receiver.");
        const keep = chargeResultEntries(account, 1);
        if (keep !== null) return keep;
        refined.set(view.id, local.id);
        continue;
      }
      const narrowing = node?.kind === "Identifier" && node.tsonic.role === "value" ? node.tsonic.narrowing
        : (node?.kind === "PropertyAccessExpression" || node?.kind === "ElementAccessExpression") && "receiverCheck" in node.tsonic
          ? node.tsonic.receiverCheck : null;
      if (node !== undefined && narrowing != null && narrowing.kind !== "identity") {
        let subject: TirSyntaxOccurrence = node;
        if (subject.kind === "PropertyAccessExpression" || subject.kind === "ElementAccessExpression") {
          const operand = chargeWork(account, 1);
          if (operand !== null) return operand;
          subject = subject.expression;
          while (subject.kind === "ParenthesizedExpression" || subject.kind === "NonNullExpression") {
            const child = chargeWork(account, 1);
            if (child !== null) return child;
            subject = subject.expression;
          }
        }
        const resolution = subject.kind === "Identifier" && subject.tsonic.role === "value" ? subject.tsonic.resolution : null;
        const held = local?.role.kind === "temporary" && (node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression")
          ? holders.get(local.id) : undefined;
        const owner = held !== undefined && typeof held !== "number" && !("kind" in held) ? held : local?.source;
        if (resolution?.kind !== "local" || local === undefined ||
          owner?.body !== resolution.local.body || owner.local !== resolution.local.local ||
          narrowing.source !== local.storage || narrowing.result !== view.storage)
          return bodyFrontier("A narrowed reference local must retain its actual selected storage and checked value.");
        if (narrowing.kind === "class-narrowed") {
          const producer = caughtValueKind(deps, input, local);
          if (producer === null) return bodyFrontier("A narrowed class read must retain its original caught payload storage.");
          if (producer !== "reference") return producer;
          caught = true;
        } else if (!(held !== undefined || local.role.kind === "parameter" && local.mode === "by-value" || local.role.kind === "user" && local.mode === "local"
          || local.role.kind === "capture" && local.mode === "captured-value"))
          return bodyFrontier("A narrowed reference local must retain its actual selected storage and checked value.");
        const keep = chargeResultEntries(account, 1);
        if (keep !== null) return keep;
        refined.set(view.id, local.id);
        continue;
      }
      const info = node?.kind === "PropertyAccessExpression" && node.tsonic.role === "value" ? node.tsonic.narrowing : null;
      let binding = null;
      if (node?.kind === "BindingElement" && node.tsonic.role === "field-binding") {
        const selectedWork = chargeWork(account, 3);
        if (selectedWork !== null) return selectedWork;
        if (node.tsonic.initializer !== null) binding = node.tsonic;
      }
      const selected = info?.kind === "narrowed" ? info.source : binding?.field.decision.read ?? null;
      const present = info?.kind === "narrowed" ? info.result : binding?.present ?? null;
      if (local?.role.kind !== "temporary" || local.mode !== "local"
        || selected !== local.storage || present !== view.storage || saved.has(local.id))
        return bodyFrontier("A narrowed reference retains its actual checked field and saved optional value.");
      const storage = deps.typeOf(local.storage);
      const cut = accountFailure(account);
      if (cut !== null) return cut;
      if (storage.kind !== "optional" || storage.value !== view.storage)
        return bodyFrontier("A narrowed reference retains the present carrier of its saved optional value.");
      const keep = chargeResultEntries(account, 2);
      if (keep !== null) return keep;
      refined.set(view.id, local.id);
      saved.set(local.id, view.id);
    }
  }
  const assigned = new Set<LocalId>();
  let savedCount = 0;
  let optionalValues: Map<LocalId, OptionalValue> | null = null;
  let copies: Map<LocalId, ReferenceCopy> | null = null;
  for (const block of mir.blocks) {
    const blockWork = chargeWork(account, 1);
    if (blockWork !== null) return blockWork;
    for (const statement of block.statements) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (statement.kind !== "assign") continue;
      const targetPlace = mir.places[statement.place];
      if (targetPlace?.base.kind !== "local") continue;
      const target = targetPlace.base;
      const expected = holders.get(target.local);
      const savedView = saved?.get(target.local);
      if (savedView !== undefined) {
        const paid = chargeWork(account, 4) ?? chargeResultEntries(account, 1);
        if (paid !== null) return paid;
        const operand = statement.value.kind === "use" ? statement.value.operand : null;
        const original = operand?.kind === "place" ? mir.places[operand.place] : undefined;
        const view = mir.places[savedView];
        if (expected !== undefined || assigned.has(target.local) || original?.base.kind !== "place" || view?.base.kind !== "checked"
          || view.base.place !== targetPlace.id || original.base.tir.node !== view.base.tir.node || statement.tir.node !== view.base.tir.node
          || original.base.tir.body !== tir.body || statement.tir.body !== tir.body || original.storage !== targetPlace.storage
          || places.get(original.id)?.value !== "reference-optional")
          return bodyFrontier("A saved optional reference requires one actual copy of its selected field value.");
        assigned.add(target.local);
        savedCount += 1;
        continue;
      }
      if (expected === undefined) {
        if (statement.value.kind === "use" && statement.value.operand.kind === "place") {
          const operand = statement.value.operand.place;
          const from = places.get(operand);
          if (from?.kind === "field" && from.sourceReference && (from.value === "reference" || from.value === "reference-optional")) {
            const work = chargeWork(account, 1);
            if (work !== null) return work;
            const local = mir.locals[target.local];
            if (local?.role.kind !== "temporary") continue;
            const read = chargeWork(account, 1);
            if (read !== null) return read;
            const original = mir.places[operand];
            if (local.mode !== "local" || local.storage !== targetPlace.storage || original?.storage !== targetPlace.storage
              || original.base.kind !== "place" || original.base.tir.body !== tir.body
              || statement.tir.body !== tir.body || original.base.tir.node !== statement.tir.node || copies?.has(target.local))
              return bodyFrontier("A saved projected value requires the actual source, carrier and one temporary copy.");
            const retained = chargeResultEntries(account, copies === null ? 3 : 2);
            if (retained !== null) return retained;
            (copies ??= new Map()).set(target.local, { statement, value: from.value });
          }
          continue;
        }
        if (statement.value.kind !== "convert") continue;
        const selected = statement.value.operation.decision;
        const operation = selected.kind === "selected" && selected.execution.kind === "pure" && selected.operation.kind === "conversion"
          && selected.operation.embedding.kind === "conversion" && (selected.operation.embedding.conversion === "absence"
          || selected.operation.embedding.conversion === "optional-injection") ? selected.operation : null;
        if (!hasWriteOnly && operation === null) continue;
        const admission = chargeWork(account, 1);
        if (admission !== null) return admission;
        const local = mir.locals[target.local];
        if (local?.role.kind !== "temporary" || operation?.embedding.kind !== "conversion" ||
          operation.embedding.check.kind !== "none") continue;
        const paid = chargeWork(account, 2);
        if (paid !== null) return paid;
        const site = source.get(statement.tir.node);
        const absent = operation.embedding.conversion === "absence";
        if (absent && site?.kind === "CallExpression" && statement.value.operand.kind === "place") {
          const transportWork = chargeWork(account, 1);
          if (transportWork !== null) return transportWork;
          if (operation.embedding.transport === "tuple-argument") continue;
        }
        const phase = site?.tsonic;
        const conversion = phase !== undefined && phase !== null && "conversion" in phase ? phase.conversion : null;
        if (!absent && conversion?.kind !== "convert") continue;
        const checked = conversion?.kind === "convert" ? conversion.operation.decision.operation : null;
        const from = deps.typeOf(operation.from);
        const stop = accountFailure(account);
        if (stop !== null) return stop;
        if (!absent && from.kind !== "declared" && from.kind !== "shape") continue;
        let exactPayload = true;
        if (!absent) {
          const typeWork = chargeWork(account, 1);
          if (typeWork !== null) return typeWork;
          const to = deps.typeOf(operation.to);
          const stopped = accountFailure(account);
          if (stopped !== null) return stopped;
          exactPayload = to.kind === "optional" && to.value === operation.from;
        }
        if (checked?.kind !== "conversion" || checked.embedding.kind !== "conversion"
          || checked.embedding.conversion !== operation.embedding.conversion
          || checked.from !== operation.from || checked.to !== operation.to || checked.to !== local.storage
          || (absent ? from.kind !== "intrinsic" || from.intrinsic !== "absence" : !exactPayload)
          || optionalValues?.has(local.id) === true)
          return bodyFrontier(absent ? "An absence materialization requires its actual selected source and one temporary destination."
            : "An optional reference materialization requires its actual selected source and one temporary destination.");
        const retention = chargeResultEntries(account, optionalValues === null ? 3 : 2);
        if (retention !== null) return retention;
        optionalValues ??= new Map();
        optionalValues.set(local.id, { statement, operand: statement.value.operand });
        includesAbsence ||= absent;
        continue;
      }
      const admission = chargeWork(account, 2);
      if (admission !== null) return admission;
      const operand = statement.value.kind === "use" ? statement.value.operand : null;
      const sourcePlace = operand?.kind === "place" ? mir.places[operand.place]?.base : undefined;
      const sourceLocal = sourcePlace?.kind === "local" ? mir.locals[sourcePlace.local] : undefined;
      if (assigned.has(target.local) || typeof expected === "number" || "kind" in expected
        && (expected.kind === "ForOfStatement" || expected.kind === "NewExpression"))
        return bodyFrontier("A held reference retains only one actual selected producer.");
      if ("kind" in expected) {
        const paid = chargeWork(account, 3);
        if (paid !== null) return paid;
        const original = operand?.kind === "place" ? mir.places[operand.place] : undefined;
        if (statement.value.kind === "convert" && expected.kind === "Identifier" && expected.tsonic.role === "value"
          && expected.tsonic.narrowing?.kind === "guarded-read") {
          const guard = expected.tsonic.narrowing;
          const name = expected.tsonic.resolution;
          const decision = statement.value.operation.decision;
          const operation = decision.operation;
          const offered = statement.value.operand;
          const parent = offered.kind === "place" ? mir.places[offered.place]?.base : undefined;
          const source = parent?.kind === "local" ? mir.locals[parent.local] : undefined;
          if (operation.kind !== "native-sum-projection" || decision.execution.kind !== "pure"
            || name.kind !== "local" || source?.source?.body !== name.local.body || source.source.local !== name.local.local
            || source.storage !== guard.source || operation.from !== guard.source || operation.to !== guard.result
            || targetPlace.storage !== guard.result || statement.tir.body !== tir.body || statement.tir.node !== expected.id)
            return bodyFrontier("A narrowed array receiver retains the selected case of its original local.");
        } else if (original === undefined || sourcePlace?.kind !== "place" && sourcePlace?.kind !== "checked"
          || sourcePlace.tir.body !== tir.body || source.get(sourcePlace.tir.node) !== expected
          || statement.tir.body !== tir.body || statement.tir.node !== expected.id || original.storage !== targetPlace.storage
          || (sourcePlace.kind === "place" ? places.get(original.id)?.value !== references.get(target.local)
            : refined?.has(original.id) !== true || references.get(target.local) !== "reference"))
          return bodyFrontier("A held reference retains one actual projected or checked field operand.");
      } else {
        if (sourceLocal?.source?.body !== expected.body || sourceLocal.source.local !== expected.local || sourceLocal.storage !== targetPlace.storage)
          return bodyFrontier("A held reference retains one actual copy of its selected local binding.");
        if (sourceLocal.role.kind === "capture") {
          const paid = chargeWork(account, 1);
          if (paid !== null) return paid;
          const capture = tir.captures[sourceLocal.role.index];
          if (capture?.local.body !== expected.body || capture.local.local !== expected.local || expected.body === tir.body
            || capture.capture === null || sourceLocal.mode !== capture.capture)
            return bodyFrontier("A held reference retains the actual qualified capture of its checked binding.");
        } else if (expected.body !== tir.body || !(sourceLocal.role.kind === "parameter" && sourceLocal.mode === "by-value"
          || sourceLocal.role.kind === "user" && sourceLocal.mode === "local"))
          return bodyFrontier("A held reference retains one actual copy of its selected local binding.");
      }
      const retained = chargeResultEntries(account, 1);
      if (retained !== null) return retained;
      assigned.add(target.local);
    }
    const terminal = chargeWork(account, 1);
    if (terminal !== null) return terminal;
    const terminator = block.terminator;
    const destination = "destination" in terminator && terminator.destination !== null ? mir.places[terminator.destination]?.base : undefined;
    if (destination?.kind !== "local") continue;
    if (saved?.has(destination.local) === true)
      return bodyFrontier("A saved optional field value cannot be replaced by a call result.");
    const expected = holders.get(destination.local);
    if (expected === undefined) continue;
    if (terminator.tir.body !== tir.body || assigned.has(destination.local))
      return bodyFrontier("A selected held reference retains only its actual evaluated destination.");
    if (typeof expected !== "number" && "kind" in expected && expected.kind === "NewExpression") {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      if (terminator.kind !== "allocate-reference" || terminator.formation !== "class" || terminator.tir.node !== expected.id ||
        !("classConstruction" in expected.tsonic) || expected.tsonic.classConstruction.receiver.storage !== mir.locals[destination.local]?.storage)
        return bodyFrontier("A held allocation retains its selected instance in its actual destination.");
    } else if (terminator.kind !== "call" || (typeof expected === "number" ? terminator.tir.node !== expected
      : !("kind" in expected) || expected.kind !== "ForOfStatement" || expected.tsonic.role !== "iterator"
        || terminator.tir.node !== expected.id || terminator.callee.kind !== "iterator" || terminator.callee.role !== "next"
        || terminator.callee.selection !== expected.tsonic.calls.next))
      return bodyFrontier("A selected held reference retains only its actual evaluated call destination.");
    const retained = chargeResultEntries(account, 1);
    if (retained !== null) return retained;
    assigned.add(destination.local);
  }
  if (assigned.size - savedCount !== holders.size || savedCount !== (saved?.size ?? 0))
    return bodyFrontier("Every held reference has its actual producer occurrence.");
  if (copies !== null) {
    const stopped = verifyReferenceCopies(mir, copies, account);
    if (stopped !== null) return stopped;
  }
  const retained = hasResult || hasWriteOnly ? chargeResultEntries(account, Number(hasResult) + Number(hasWriteOnly)) : null;
  if (retained !== null) return retained;
  return { kind: "complete", value: { needsReferenceEffects: places.size !== inlineCount, references, resultOf: hasResult ? local => {
    const actual = holders.get(local);
    return typeof actual === "number" ? actual : actual !== undefined && "kind" in actual
      && (actual.kind === "ForOfStatement" || actual.kind === "NewExpression") ? actual.id : null;
  } : null, places, keySlots, includesAbsence, optionalValues, refined, saved, copies, caught, writtenHolding: !hasWriteOnly ? null : (place, member, storage) => {
    const read = chargeWork(account, 4);
    if (read !== null) return read;
    const original = mir.places[place];
    const selected = places.get(place);
    const base = original?.base;
    if (base?.kind !== "place" || base.projection.kind !== "field" || selected?.kind !== "field" || selected.value !== "write-only"
      || selected.member.decision.primary !== member.decision.primary || original?.storage !== storage) return { kind: "complete", value: null };
    return checkedHolding(base.tir.node, selected.member, storage);
  } } };
}

export function projectionEffects(deps: BodyRoundDeps, referenceFormals: ReadonlyMap<number, IncomingFamily> | null,
  referenceCaptures: ReadonlySet<number> | null, classReceiver: boolean,
  projections: ProjectionPath[], grow: (records: number, references: number) => DataflowStop | null,
  admitDepth: (depth: number) => DataflowStop | null, bindings: CallFieldBindings) {
  const paths = new Map<string | bigint, ProjectionPathId>();
  let heldFieldPaths: Map<MemberSelection, ProjectionPathId> | null = null;
  let descendants: Map<ProjectionPathId, Map<string | bigint, ProjectionPathId>> | null = null;
  let depths: Map<ProjectionPathId, number> | null = null;
  let boundPaths: Map<ProjectionPathId, Map<BoundProducerId, BoundProducerId>> | null = null;
  let roots: Map<BoundProducerId, BoundProducerId> | null = null;
  const reads = new Map<number, Set<ProjectionPathId>>();
  let writes: Map<number, Set<ProjectionPathId>> | null = null;
  let captureReads: Map<number, Set<ProjectionPathId>> | null = null;
  let captureWrites: Map<number, Set<ProjectionPathId>> | null = null;
  let receiverReads: Map<number, Set<ProjectionPathId>> | null = null;
  let receiverWrites: Map<number, Set<ProjectionPathId>> | null = null;
  const related = (kind: IncomingRole, index: number, family: "field" | "array") => {
    if (kind !== "parameter") return family === "field" && (kind === "receiver" ? classReceiver : referenceCaptures?.has(index) === true);
    const offered = referenceFormals?.get(index);
    return offered === family || offered === "field-and-array";
  };
  const effectsAt = (kind: IncomingRole, access: Access) => kind === "parameter" ? access === "read" ? reads : writes
    : kind === "receiver" ? access === "read" ? receiverReads : receiverWrites
      : access === "read" ? captureReads : captureWrites;
  function intern(projection: ScalarProjection, parent: ProjectionPathId | null): ProjectionPathId | DataflowStop {
    const { account } = deps;
    const admission = projection.kind === "field" ? admitSelectionIdentity(projection.member, account) : chargeWork(account, 1)
      ?? (projection.kind === "index" ? admitIntegerKey(projection.constant, count => chargeWork(account, count)) : null);
    if (admission !== null) return admission;
    const key = projection.kind === "field" ? encodeKey(fieldProjectionIdentityData(projection.member))
      : projection.kind === "index" ? projection.constant : "element";
    let members = parent === null ? paths : descendants?.get(parent);
    let id = members?.get(key);
    if (id === undefined) {
      if (parent !== null) {
        const admission = chargeWork(account, 1);
        if (admission !== null) return admission;
        if (projections[parent]?.id !== parent) return bodyFrontier("A projection extends its actual earlier path.");
        const depth = (depths?.get(parent) ?? 1) + 1;
        const stop = admitDepth(depth) ?? chargeResultEntries(account, (descendants === null ? 2 : 0) + (members === undefined ? 2 : 0) + 1);
        if (stop !== null) return stop;
        descendants ??= new Map();
        depths ??= new Map();
        if (members === undefined) {
          members = new Map();
          descendants.set(parent, members);
        }
        depths.set(projectionPathId(projections.length), depth);
      }
      const retained = (parent === null ? admitDepth(1) : null) ?? grow(1, parent === null ? 0 : 1) ?? chargeResultEntries(account, 3);
      if (retained !== null) return retained;
      id = projectionPathId(projections.length);
      projections.push({ id, parent, projection: projection.kind === "field" ? { kind: "field", member: projection.member }
        : projection.kind === "index" ? { kind: "index", constant: projection.constant } : { kind: "element" } });
      if (members === undefined) return bodyFrontier("A projection retains the actual index for its parent.");
      members.set(key, id);
    } else if (projection.kind === "field") {
      const { member } = projection;
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      const path = projections[id];
      if (path?.projection.kind !== "field") return bodyFrontier("A field path requires its actual retained field.");
      const previous = path.projection.member;
      if (previous !== member) {
        const offered = chargeWork(account, 4);
        if (offered !== null) return offered;
        const first = previous.decision;
        const { read: firstRead, write: firstWrite } = first;
        const { read: laterRead, write: laterWrite } = member.decision;
        if (firstRead !== null && laterRead !== null && firstRead !== laterRead
          || firstWrite !== null && laterWrite !== null && firstWrite !== laterWrite)
          return bodyFrontier("The same field path requires agreeing selected types for each reached access.");
        const read = firstRead ?? laterRead;
        const write = firstWrite ?? laterWrite;
        if (read !== firstRead || write !== firstWrite) {
          const retained = chargeWork(account, 10) ?? chargeResultEntries(account, 4);
          if (retained !== null) return retained;
          const { key, origins, selectedDeclarations, primary, bindings, getter, setter, location } = first;
          const selected = { getter: previous.getter, setter: previous.setter,
            decision: { key, origins, selectedDeclarations, primary, bindings, read, write, getter, setter, location } };
          projections[id] = { id, parent, projection: { kind: "field", member: selected } };
        }
      }
    }
    return id;
  }
  function heldFieldPath(member: MemberSelection): ProjectionPathId | DataflowStop {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const known = heldFieldPaths?.get(member);
    if (known !== undefined) return known;
    const path = intern({ kind: "field", member }, null);
    if (typeof path !== "number") return path;
    const retained = chargeResultEntries(deps.account, heldFieldPaths === null ? 2 : 1);
    if (retained !== null) return retained;
    (heldFieldPaths ??= new Map()).set(member, path);
    return path;
  }
  function remember(projection: ScalarProjection, parent: ProjectionPathId | null): ProjectionPathId | DataflowStop {
    if (parent === null && heldFieldPaths !== null && projection.kind === "field") {
      const read = chargeWork(deps.account, 1);
      if (read !== null) return read;
      const known = heldFieldPaths.get(projection.member);
      if (known !== undefined) return known;
    }
    return intern(projection, parent);
  }
  function observeAt(access: Access, family: "field" | "array", origins: Origins, bound: readonly BoundProducer[],
    producers: readonly Producer[], mode: "selected-access" | "applied-may-effect" | "array-alternative",
    locate: (parent: ProjectionPathId | null) => ProjectionPathId | DataflowStop,
    retain: ((producer: IncomingValue, path: ProjectionPathId) => DataflowStop | null) | null = null): DataflowStop | null {
    const { account } = deps;
    if (mode === "selected-access" && origins.includesAbsence ||
      mode !== "array-alternative" && origins.kind === "complete" && origins.producers.length === 0 && !origins.includesAbsence)
      return bodyFrontier("A held field access requires the actual present receiver at the occurrence.");
    if (origins.producers.length === 0) return null;
    if (access === "write" && writes === null && (referenceCaptures === null || referenceFormals !== null)) {
      const retained = chargeResultEntries(account, 1);
      if (retained !== null) return retained;
      writes = new Map();
    }
    for (let index = 0; index < origins.producers.length; index += 1) {
      const paid = chargeWork(account, 3);
      if (paid !== null) return paid;
      const identity = origins.producers[index];
      const subject = identity === undefined ? undefined : bound[identity];
      const producer = subject === undefined ? undefined : producers[subject.producer];
      if (mode === "array-alternative" && producer?.path === null && (producer.kind === "immutable-string"
        || producer.kind === "immutable-string-read" || producer.kind === "immutable-operation-result"
        || producer.kind === "immutable-call-result" || producer.kind === "code-value")) continue;
      if (family === "array" && producer?.path === null &&
        (producer.kind === "allocation" || producer.kind === "created-call-result" && producer.exit === "return")) {
        const path = locate(null);
        if (typeof path !== "number") return path;
        continue;
      }
      if (producer?.kind !== "parameter" && producer?.kind !== "capture" && producer?.kind !== "receiver")
        return bodyFrontier("A held projection requires its actual incoming reference producer and storage family.");
      const slot = producer.kind === "receiver" ? 0 : producer.index;
      if (!related(producer.kind, slot, family)
        || producer.path !== null && family !== "field")
        return bodyFrontier("A held projection requires its actual incoming reference producer and storage family.");
      const id = locate(producer.path);
      if (typeof id !== "number") return id;
      const retained = retain?.(producer, id) ?? null;
      if (retained !== null) return retained;
      let inventory = effectsAt(producer.kind, access);
      if (inventory === null) {
        const retained = chargeResultEntries(account, 1);
        if (retained !== null) return retained;
        inventory = new Map();
        if (producer.kind === "parameter") writes = inventory;
        else if (producer.kind === "receiver") {
          if (access === "read") receiverReads = inventory;
          else receiverWrites = inventory;
        } else if (access === "read") captureReads = inventory;
        else captureWrites = inventory;
      }
      let effect = inventory.get(slot);
      if (effect === undefined) {
        const retained = chargeResultEntries(account, 2);
        if (retained !== null) return retained;
        effect = new Set();
        inventory.set(slot, effect);
      }
      if (!effect.has(id)) {
        const retained = grow(0, 1) ?? chargeResultEntries(account, 1);
        if (retained !== null) return retained;
        effect.add(id);
      }
    }
    return null;
  }
  function observe(access: Access, projection: ScalarProjection, origins: Origins, bound: readonly BoundProducer[],
    producers: readonly Producer[], retain: ((producer: IncomingValue, path: ProjectionPathId) => DataflowStop | null) | null = null): DataflowStop | null {
    return observeAt(access, projection.kind === "field" ? "field" : "array", origins, bound,
      producers, "selected-access", parent => remember(projection, parent), retain);
  }
  function projectValue(receiver: OriginsId, absence: boolean, values: ValueOrigins, bound: BoundProducer[],
    producers: Producer[], admit: AdmitOrigins,
    locate: (parent: ProjectionPathId | null) => ProjectionPathId | DataflowStop): OriginsId | DataflowStop {
    const paid = chargeWork(deps.account, 1);
    if (paid !== null) return paid;
    const held = values.rows[receiver];
    if (held === undefined || held.includesAbsence || held.kind === "complete" && held.producers.length === 0)
      return bodyFrontier("A reference projection needs its actual present receiver Origins.");
    return projectOrigins(deps, values, held, absence, admit, identity => {
      const read = chargeWork(deps.account, 3);
      if (read !== null) return read;
      const subject = bound[identity];
      const producer = subject === undefined ? undefined : producers[subject.producer];
      if (subject === undefined || producer?.kind !== "parameter" && producer?.kind !== "capture" && producer?.kind !== "receiver"
        || !related(producer.kind, producer.kind === "receiver" ? 0 : producer.index, "field"))
        return bodyFrontier("A projected field value needs its actual incoming reference producer.");
      const path = locate(producer.path);
      if (typeof path !== "number") return path;
      const root = producer.path === null ? identity : roots?.get(identity);
      if (root === undefined) return bodyFrontier("A projected reference retains its actual root binding.");
      let scoped = boundPaths?.get(path);
      const known = scoped?.get(root);
      if (known !== undefined) return known;
      const growth = grow(2, 3) ?? chargeResultEntries(deps.account, 4 + (roots === null ? 2 : 0) + (scoped === undefined ? 2 : 0));
      if (growth !== null) return growth;
      boundPaths ??= new Map();
      roots ??= new Map();
      if (scoped === undefined) {
        scoped = new Map();
        boundPaths.set(path, scoped);
      }
      const producerIdentity = producerId(producers.length);
      const boundIdentity = boundProducerId(bound.length);
      producers.push(producer.kind === "receiver" ? { id: producerIdentity, path, kind: "receiver" }
        : { id: producerIdentity, path, kind: producer.kind, index: producer.index });
      bound.push({ id: boundIdentity, producer: producerIdentity, bindings: subject.bindings, context: subject.context });
      scoped.set(root, boundIdentity);
      roots.set(boundIdentity, root);
      return boundIdentity;
    });
  }
  function value(projection: HeldProjection, receiver: OriginsId, values: ValueOrigins, bound: BoundProducer[],
    producers: Producer[], admit: AdmitOrigins): OriginsId | DataflowStop {
    if (projection.kind !== "field") return bodyFrontier("A reference projection needs its actual field.");
    return projectValue(receiver, projection.value === "reference-optional", values, bound, producers, admit,
      parent => remember(projection, parent));
  }
  function fieldAtEntry(path: ProjectionPathId, receiver: OriginsId, values: ValueOrigins, bound: BoundProducer[],
    producers: Producer[], admit: AdmitOrigins, holding: HeldProjections["writtenHolding"], written: PlaceId | null): OriginsId | DataflowStop {
    const paid = chargeWork(deps.account, 2);
    if (paid !== null) return paid;
    const row = projections[path];
    if (row?.id !== path || row.parent !== null || row.projection.kind !== "field")
      return bodyFrontier("An unchanged receiver field retains its actual relative projection.");
    const { read, write } = row.projection.member.decision;
    const storage = read ?? write;
    if (storage === null) return bodyFrontier("An unchanged receiver field retains its actual storage type.");
    let kind = fieldHolding(valueKind(deps, storage));
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    if (kind === null && holding !== null && written !== null) {
      const actual = holding(written, row.projection.member, storage);
      if (actual.kind !== "complete") return actual;
      kind = actual.value;
    }
    if (kind !== "reference" && kind !== "reference-optional")
      return bodyFrontier("An unchanged reference field retains its actual value holding.");
    return projectValue(receiver, kind === "reference-optional", values, bound, producers, admit, parent =>
      parent === null ? path : bodyFrontier("An unchanged receiver field starts at its actual lexical receiver."));
  }
  function callerPath(rows: readonly ProjectionPath[], id: ProjectionPathId, view: CallFieldView,
    parent: ProjectionPathId | null): ProjectionPathId | DataflowStop {
    if (view === "outside") return bodyFrontier("A materialized field path requires a selected object argument.");
    if (view !== null && "kind" in view) return view;
    let image = parent;
    const transported = projectCallFields(deps.account, rows, id, view, bindings, member => {
      const selected = remember({ kind: "field", member }, image);
      if (typeof selected !== "number") return selected;
      image = selected;
      return null;
    });
    if (transported.kind !== "complete") return transported;
    return transported.value && image !== null ? image : bodyFrontier("An applied data field has no actual selected caller correspondence.");
  }
  function call(operation: Call, access: Access, incoming: AppliedSummary["parameters"][number] | AppliedSummary["captures"][number], callee: Summary,
    caller: RelationalArena, localRead: ((identify: () => ProjectionPathId | DataflowStop) => boolean | DataflowStop) | null): DataflowStop | null {
    const { source } = incoming;
    const { paths } = access === "read" ? source.reads : source.writes;
    for (let index = 0; index < paths.length; index += 1) {
      const admitted = chargeWork(deps.account, 2);
      if (admitted !== null) return admitted;
      const id = paths[index];
      const path = id === undefined ? undefined : callee.arena.projections[id];
      if (path === undefined || path.id !== id
        || path.projection.kind !== "field" && path.projection.kind !== "element" && path.projection.kind !== "index")
        return bodyFrontier("An applied access requires its actual direct callee projection.");
      const projection = path.projection;
      let arrayAlternativeAccess = false;
      let view: ReferenceArgumentView | null = null;
      if (projection.kind === "field") {
        const { decision } = projection.member;
        const { location } = decision;
        const storage = access === "read" ? decision.read : decision.write;
        if (location.kind !== "data" || location.receiver !== "by-reference" || location.check.kind !== "none" || storage === null)
          return bodyFrontier("An applied field access requires the selected unchecked reference access.");
        const paid = chargeWork(deps.account, 1);
        if (paid !== null) return paid;
        const selected = "slot" in source
          ? callFieldView(deps, operation, source.slot.kind, source.slot.kind === "receiver" ? 0 : source.slot.index)
          : callFieldView(deps, operation, "capture", source.index);
        if (selected === "outside") continue;
        if (selected !== null && "kind" in selected) return selected;
        view = selected;
      } else {
        const admission = chargeWork(deps.account, 3);
        if (admission !== null) return admission;
        if (!("slot" in source) || source.slot.kind !== "parameter") return bodyFrontier("An applied element access requires its actual selected array formal.");
        const { slot } = source;
        const signature = deps.signatureOf(callee.signature);
        const prior = accountFailure(deps.account);
        if (prior !== null) return prior;
        const formal = signature.parameters[slot.index];
        const storage = formal === undefined ? null : deps.typeOf(formal.type);
        const sum = storage?.kind === "union" || storage?.kind === "optional";
        const alternative = sum ? referenceAlternatives(deps, storage, array => array) : null;
        if (alternative !== null) {
          const read = chargeWork(deps.account, 1);
          if (read !== null) return read;
        }
        const carrier = alternative === null ? storage : deps.typeOf(alternative);
        const stopped = accountFailure(deps.account);
        if (stopped !== null) return stopped;
        if (path.parent !== null || carrier?.kind !== "array" && carrier?.kind !== "fixed-array" || formal?.passing !== "by-value"
          || access === "write" && carrier.kind === "array" && carrier.readonly)
          return bodyFrontier("An applied element access requires its actual selected array formal.");
        const kind = valueKind(deps, carrier.element);
        const cut = accountFailure(deps.account);
        if (cut !== null) return cut;
        if (kind !== "primitive") {
          const charged = chargeWork(deps.account, 1);
          if (charged !== null) return charged;
          const element = deps.typeOf(carrier.element);
          const status = accountFailure(deps.account);
          if (status !== null) return status;
          if (access !== "read" || element.kind !== "string")
            return bodyFrontier("An applied element access requires its actual incoming scalar or immutable text storage.");
        }
        if (alternative !== null) {
          const charge = chargeWork(deps.account, 1);
          if (charge !== null) return charge;
          const actual = selectedCallDecision(operation.callee)?.parameters[slot.index];
          if (actual?.kind === "sum-argument" && actual.injection.alternative !== alternative) continue;
          arrayAlternativeAccess = true;
        }
      }
      if (incoming.values.length === 0) return bodyFrontier("An applied access requires its actual incoming reference subjects.");
      let mapped: ProjectionPathId | null = null;
      if (projection.kind === "field" && path.parent === null && localRead !== null) {
        const privateRead = localRead(() => {
          const selected = callerPath(callee.arena.projections, path.id, view, null);
          if (typeof selected === "number") mapped = selected;
          return selected;
        });
        if (typeof privateRead !== "boolean") return privateRead;
        if (privateRead) continue;
      }
      for (let subject = 0; subject < incoming.values.length; subject += 1) {
        const prepay = chargeWork(deps.account, 2);
        if (prepay !== null) return prepay;
        const value = incoming.values[subject];
        const origins = value?.kind === "caller" ? caller.origins[value.value.origins] : undefined;
        if (origins === undefined || value?.kind !== "caller" || origins.id !== value.value.origins)
          return bodyFrontier("An applied field access requires its actual caller Origins.");
        const transported = projection.kind === "field"
          ? observeAt(access, "field", origins, caller.boundProducers, caller.producers, "applied-may-effect",
            parent => parent === null && mapped !== null ? mapped : callerPath(callee.arena.projections, path.id, view, parent))
          : observeAt(access, "array", origins, caller.boundProducers, caller.producers,
            arrayAlternativeAccess ? "array-alternative" : "selected-access", parent => remember(projection, parent));
        if (transported !== null) return transported;
      }
    }
    return null;
  }
  function appliedValue(operation: Call, callee: Summary, producer: IncomingValue, path: ProjectionPathId, receiver: OriginsId,
    values: ValueOrigins, bound: BoundProducer[], producers: Producer[], admit: AdmitOrigins,
    readHeld: ((identify: () => ProjectionPathId | DataflowStop) => OriginsId | DataflowStop | null) | null): OriginsId | DataflowStop {
    const paid = chargeWork(deps.account, 1);
    if (paid !== null) return paid;
    const view = producer.kind === "receiver" ? null : callFieldView(deps, operation, producer.kind, producer.index);
    if (view === "outside") return bodyFrontier("A projected field value requires a selected object argument.");
    if (view !== null && "kind" in view) return view;
    let knownPath: ProjectionPathId | null = null;
    const loaded = readHeld?.(() => {
      const selected = callerPath(callee.arena.projections, path, view, null);
      if (typeof selected === "number") knownPath = selected;
      return selected;
    });
    if (loaded !== undefined && loaded !== null) return loaded;
    return projectValue(receiver, false, values, bound, producers, admit,
      parent => parent === null && knownPath !== null ? knownPath : callerPath(callee.arena.projections, path, view, parent));
  }
  return { paths: (access: Access, kind: IncomingRole, index: number) => effectsAt(kind, access)?.get(index),
    projections, remember, heldFieldPath, observe, value, fieldAtEntry, call, appliedValue, callerPath,
    resultPath: (rows: readonly ProjectionPath[], path: ProjectionPathId) => callerPath(rows, path, null, null) };
}
