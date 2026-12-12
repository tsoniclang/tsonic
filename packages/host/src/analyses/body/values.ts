import type { DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import { requirePresent } from "../../diag/index.js";
import type { BlockId, BoundProducerId, DefId, OpenBoundaryId, OriginsId, PlaceId, ProducerId, TyId } from "../../ids/contract.js";
import { originsId } from "../../ids/index.js";
import type { AppliedOriginsValue, AppliedSubject, AppliedSummary, Origins, Producer, RelationalArena } from "../../ir-facts/contract.js";
import type { NativeCarrierResult, TypeTerm } from "../../ir-types/contract.js";
import { nativeCarrierOf, nativeStringUnionBaseOf, nativeSumCarrierOf, optionalValueDomainOf } from "../../ir-types/index.js";
import type { MirPlace } from "../../ir-mir/contract.js";
import type { BodyRoundDeps, BodyRoundInput } from "./contract.js";
import { orderedRows } from "./source.js";
import { admitTupleProjection, bodyFrontier } from "./places.js";
import type { StorageSlot } from "./places.js";
import type { CompletionImage, ReadCallBoundary } from "./created-results.js";
import type { CreatedReturn, CreatedCompletion } from "./created-results.js";
import { admitCreatedCompletion } from "./created-results.js";

const maximumSafeIdDigits = 16;
const noBoundaries: readonly OpenBoundaryId[] = [];

function producerOf(arena: RelationalArena, selected: BoundProducerId | undefined): Producer | null {
  const bound = selected === undefined ? undefined : arena.boundProducers[selected];
  return bound === undefined ? null : arena.producers[bound.producer] ?? null;
}

export function outsideAllocatedField(deps: BodyRoundDeps, arena: RelationalArena, returns: ReadonlyMap<BlockId, CreatedReturn> | null,
  origins: OriginsId, field: DefId): boolean | DataflowStop {
  const read = chargeWork(deps.account, 1);
  if (read !== null) return read;
  const row = arena.origins[origins];
  if (row?.kind !== "complete" || row.producers.length === 0 || row.includesAbsence) return false;
  const outside = (producer: Producer | null): boolean | DataflowStop => {
    if (producer?.kind !== "allocation" || producer.path !== null || producer.at.kind !== "node") return false;
    const relation = deps.authoredInstanceField(deps.account, field, producer.at.node);
    return relation.kind !== "complete" ? relation : relation.value === "outside";
  };
  for (let index = 0; index < row.producers.length; index++) {
    const readOrigin = chargeWork(deps.account, 3);
    if (readOrigin !== null) return readOrigin;
    const identity = row.producers[index];
    const producer = producerOf(arena, identity);
    if (producer === null) return false;
    if (producer.kind === "created-call-result" && producer.path === null && producer.exit === "return" && returns !== null) {
      let matched = false;
      for (const result of returns.values()) {
        const step = chargeWork(deps.account, 1);
        if (step !== null) return step;
        if (result.producer !== identity) continue;
        if (!result.presentCreated || result.origins.size === 0) return false;
        const source = result.summary.arena;
        for (const subject of result.origins) {
          const paid = chargeWork(deps.account, 2);
          if (paid !== null) return paid;
          const absent = outside(producerOf(source, subject));
          if (absent !== true) return absent;
        }
        matched = true;
        break;
      }
      if (!matched) return false;
    } else {
      const absent = outside(producer);
      if (absent !== true) return absent;
    }
  }
  return true;
}

export function disjointAllocations(deps: BodyRoundDeps, arena: RelationalArena, first: OriginsId | undefined,
  second: OriginsId | undefined): boolean | DataflowStop {
  const account = deps.account;
  const read = chargeWork(account, 2);
  if (read !== null) return read;
  if (first === undefined || second === undefined || first === second) return false;
  const left = arena.origins[first];
  const right = arena.origins[second];
  if (left?.kind !== "complete" || right?.kind !== "complete" || left.includesAbsence || right.includesAbsence
    || left.producers.length === 0 || right.producers.length === 0) return false;
  const fresh = (subjects: readonly BoundProducerId[], position: number): ProducerId | null | DataflowStop => {
    const paid = chargeWork(account, 3);
    if (paid !== null) return paid;
    const producer = producerOf(arena, subjects[position]);
    return producer?.kind === "allocation" && producer.path === null && producer.at.kind === "node" && producer.at.node.kind === "body"
      ? producer.id : null;
  };
  if (left.producers.length === 1 && right.producers.length === 1) {
    const before = fresh(left.producers, 0);
    if (before !== null && typeof before !== "number") return before;
    const after = fresh(right.producers, 0);
    return after !== null && typeof after !== "number" ? after : before !== null && after !== null && before !== after;
  }
  const reserve = chargeResultEntries(account, 1);
  if (reserve !== null) return reserve;
  const known = new Set<ProducerId>();
  for (let position = 0; position < left.producers.length; position += 1) {
    const id = fresh(left.producers, position);
    if (typeof id !== "number") return id ?? false;
    if (known.has(id)) continue;
    const retained = chargeResultEntries(account, 1);
    if (retained !== null) return retained;
    known.add(id);
  }
  for (let position = 0; position < right.producers.length; position += 1) {
    const id = fresh(right.producers, position);
    if (typeof id !== "number") return id ?? false;
    if (known.has(id)) return false;
  }
  return true;
}

export interface ValueOrigins {
  readonly rows: Origins[];
  readonly index: Map<string, OriginsId>;
}

export type AdmitOrigins = (references: number, retain: boolean) => DataflowStop | null;

export function visitValueSubjects(deps: BodyRoundDeps, values: readonly Origins[], value: OriginsId,
  visit: (subject: BoundProducerId) => DataflowStop | null): DataflowStop | null {
  const read = chargeWork(deps.account, 1);
  if (read !== null) return read;
  const row = values[value];
  if (row?.id !== value) return bodyFrontier("An exposed value retains its actual reaching Origins.");
  for (const subject of row.producers) {
    const stopped = chargeWork(deps.account, 1) ?? visit(subject);
    if (stopped !== null) return stopped;
  }
  return null;
}

function valueKey(deps: BodyRoundDeps, row: Origins): DataflowResult<string> {
  const size = row.producers.length + (row.kind === "open" ? row.boundaries.length : 0);
  const stop = chargeWork(deps.account, row.kind.length + 4 + size * (maximumSafeIdDigits + 1))
    ?? chargeResultEntries(deps.account, 1);
  if (stop !== null) return stop;
  return { kind: "complete", value: `${row.kind}:${row.includesAbsence ? 1 : 0}:${row.producers.join(",")}:${row.kind === "open" ? row.boundaries.join(",") : ""}` };
}

export function valueOrigins(deps: BodyRoundDeps, rows: Origins[]): DataflowResult<ValueOrigins> {
  const start = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
  if (start !== null) return start;
  const index = new Map<string, OriginsId>();
  for (const row of rows) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const key = valueKey(deps, row);
    if (key.kind !== "complete") return key;
    if (index.has(key.value))
      return bodyFrontier("A body value arena starts with distinct actual entry Origins rows.");
    const growth = chargeResultEntries(deps.account, 1);
    if (growth !== null) return growth;
    index.set(key.value, row.id);
  }
  return { kind: "complete", value: { rows, index } };
}

function nonempty<Value>(rows: readonly Value[]): rows is readonly [Value, ...Value[]] {
  return rows.length !== 0;
}

function internValue(deps: BodyRoundDeps, values: ValueOrigins, producers: readonly BoundProducerId[], includesAbsence: boolean,
  boundaries: readonly OpenBoundaryId[], admit: AdmitOrigins): OriginsId | DataflowStop {
  const candidateWork = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
  if (candidateWork !== null) return candidateWork;
  const id = originsId(values.rows.length);
  const row: Origins = nonempty(boundaries) ? { id, kind: "open", producers, includesAbsence, boundaries }
    : { id, kind: "complete", producers, includesAbsence };
  const key = valueKey(deps, row);
  if (key.kind !== "complete") return key;
  const known = values.index.get(key.value);
  if (known !== undefined) return known;
  const bound = admit(producers.length + boundaries.length, true);
  if (bound !== null) return bound;
  const growth = chargeResultEntries(deps.account, 1);
  if (growth !== null) return growth;
  values.rows.push(row);
  values.index.set(key.value, row.id);
  return row.id;
}

export function openValueOrigins(deps: BodyRoundDeps, values: ValueOrigins, producer: BoundProducerId, boundary: OpenBoundaryId,
  includesAbsence: boolean, admit: AdmitOrigins): OriginsId | DataflowStop {
  const retained = chargeResultEntries(deps.account, 2);
  return retained ?? internValue(deps, values, [producer], includesAbsence, [boundary], admit);
}

export function unknownValueOrigins(deps: BodyRoundDeps, values: ValueOrigins, boundary: OpenBoundaryId,
  includesAbsence: boolean, admit: AdmitOrigins): OriginsId | DataflowStop {
  const retained = chargeResultEntries(deps.account, 1);
  return retained ?? internValue(deps, values, [], includesAbsence, [boundary], admit);
}

export function exactValueOrigins(deps: BodyRoundDeps, values: ValueOrigins, producer: BoundProducerId,
  admit: AdmitOrigins, includesAbsence = false): OriginsId | DataflowStop {
  const retained = chargeResultEntries(deps.account, 1);
  return retained ?? internValue(deps, values, [producer], includesAbsence, [], admit);
}

export function absenceValueOrigins(deps: BodyRoundDeps, values: ValueOrigins, admit: AdmitOrigins): OriginsId | DataflowStop {
  return internValue(deps, values, [], true, [], admit);
}

export function appliedRetentionValue(deps: BodyRoundDeps, values: ValueOrigins, application: AppliedSummary,
  subject: AppliedSubject, returned: CreatedReturn | null, thrown: CreatedCompletion<"unwind"> | null,
  admit: AdmitOrigins): OriginsId | null | DataflowStop {
  if (subject.kind === "caller") {
    const paid = chargeWork(deps.account, 2);
    if (paid !== null) return paid;
    if (subject.value.owner.kind !== "body" || subject.value.owner.execution !== application.at.execution
      || values.rows[subject.value.origins]?.id !== subject.value.origins)
      return bodyFrontier("A retained field value retains its actual caller Origins.");
    return subject.value.origins;
  }
  for (const completion of [returned, thrown]) {
    if (completion === null) continue;
    const accepted = admitCreatedCompletion(deps, completion, completion.exit, application.source,
      subject.value, application.at, application.context);
    if (typeof accepted !== "boolean") return accepted;
    if (accepted) return exactValueOrigins(deps, values, completion.producer, admit);
  }
  return null;
}

function unionCount<Reference extends number>(left: readonly Reference[], right: readonly Reference[]): number {
  let count = left.length;
  let position = 0;
  for (const reference of right) {
    while (position < left.length && Number(left[position]) < reference) position += 1;
    if (left[position] !== reference) count += 1;
  }
  return count;
}

function mergeReferences<Reference extends number>(left: readonly Reference[], right: readonly Reference[]): readonly Reference[] {
  const output: Reference[] = [];
  let earlier = 0;
  let later = 0;
  while (earlier < left.length || later < right.length) {
    const first = left[earlier];
    const second = right[later];
    if (second === undefined || first !== undefined && first < second) {
      output.push(requirePresent(first, { owner: "analyses/body", query: null, origin: null,
        message: "An admitted Origins union retains its actual reference." }));
      earlier += 1;
    } else {
      output.push(second);
      later += 1;
      if (first === second) earlier += 1;
    }
  }
  return output;
}

type InlineProduct = Extract<TypeTerm, { readonly kind: "tuple" | "fixed-array" }>;

type StaticProduct = "scalar-product" | { readonly absentSlots: ReadonlySet<TyId> };
type OriginFreeProduct = StaticProduct | "optional-scalar-product";

type ValueKind = "primitive" | "absence" | "reference" | "array-reference" | "primitive-optional" | "reference-optional" | "callable"
  | "primitive-sum" | "reference-sum" | "native-aggregate" | "opaque-input" | "handle" | OriginFreeProduct | null;

export function hasValueOrigins(kind: ValueKind): boolean {
  return kind === "reference" || kind === "array-reference" || kind === "reference-optional"
    || kind === "primitive-optional" || kind === "callable" || kind === "reference-sum" || kind === "native-aggregate" || kind === "opaque-input" || kind === "handle";
}

export function hasStaticProductSlots(kind: ValueKind): kind is StaticProduct {
  return kind === "scalar-product" || kind !== null && typeof kind === "object";
}

export function isOriginFreeProduct(kind: ValueKind): kind is OriginFreeProduct {
  return kind === "optional-scalar-product" || hasStaticProductSlots(kind);
}

function inlineProductKind(deps: BodyRoundDeps, type: TyId, product: InlineProduct, read: (type: TyId) => TypeTerm | null): OriginFreeProduct | "native-aggregate" | null {
  const { account } = deps;
  const firstElement = product.kind === "fixed-array" ? product.element : null;
  let firstCarrier: NativeCarrierResult | null = null;
  if (firstElement !== null) {
    firstCarrier = nativeCarrierOf(deps.types, firstElement, read);
    if (firstCarrier.kind === "primitive") return "scalar-product";
    if (firstCarrier.kind === "resource-stop") return null;
  }
  if (chargeWork(account, 1) !== null || chargeResultEntries(account, 4) !== null) return null;
  const seen = new Map<TyId, "open" | "closed">([[type, "open"]]);
  const stack = [{ type, product, slot: 0 }];
  let bothInPlace = false;
  let hasOptionalScalar = false;
  let absentSlots: Set<TyId> | null = null;
  for (let frame = stack.at(-1); frame !== undefined; frame = stack.at(-1)) {
    if (chargeWork(account, 1) !== null) return null;
    if (frame.slot === (frame.product.kind === "tuple" ? frame.product.elements.length : 1)) {
      seen.set(frame.type, "closed");
      stack.pop();
      continue;
    }
    const position = frame.slot++;
    let element: TyId;
    if (frame.product.kind === "tuple") {
      const slot = frame.product.elements[position];
      if (slot?.kind !== "required" && slot?.kind !== "optional") return null;
      element = slot.type;
    } else {
      element = firstCarrier !== null && firstElement !== null ? firstElement : frame.product.element;
    }
    const selected: NativeCarrierResult = firstCarrier ?? nativeCarrierOf(deps.types, element, read);
    firstCarrier = null;
    if (selected.kind === "resource-stop") return null;
    if (selected.kind === "primitive") continue;
    const prior = seen.get(selected.type);
    if (prior === "open") return null;
    if (prior === "closed") continue;
    const child = read(selected.type);
    if (child?.kind === "intrinsic" && child.intrinsic === "absence") {
      if (absentSlots === null) {
        if (chargeResultEntries(account, 3) !== null) return null;
        absentSlots = new Set<TyId>();
        absentSlots.add(element);
      } else {
        if (chargeWork(account, 1) !== null) return null;
        if (!absentSlots.has(element)) {
          if (chargeResultEntries(account, 1) !== null) return null;
          absentSlots.add(element);
        }
      }
      continue;
    }
    if (child === null) return null;
    if (child.kind !== "tuple" && child.kind !== "fixed-array") {
      const leaf = nonProductKind(deps, child, read);
      if (leaf === null) return null;
      if (leaf === "primitive" || leaf === "primitive-optional" || leaf === "primitive-sum") {
        hasOptionalScalar ||= leaf === "primitive-optional";
        continue;
      }
      return "native-aggregate";
    }
    if (child.kind !== product.kind && !bothInPlace) {
      const holding = deps.carrierHoldingOf(account, child.kind);
      if (holding.kind !== "complete") return null;
      if (holding.value !== "in-place") return holding.value === "by-reference" ? "native-aggregate" : null;
      bothInPlace = true;
    }
    if (chargeResultEntries(account, 2) !== null) return null;
    seen.set(selected.type, "open");
    stack.push({ type: selected.type, product: child, slot: 0 });
  }
  return hasOptionalScalar ? "optional-scalar-product" : absentSlots === null ? "scalar-product" : { absentSlots };
}

function nonProductKind(deps: BodyRoundDeps, term: Exclude<TypeTerm, InlineProduct>, read: (type: TyId) => TypeTerm | null): ValueKind | "string" | "optional-string" {
  if (term.kind === "pointer" || term.kind === "intrinsic" && term.intrinsic === "bigint") return "primitive";
  if (term.kind === "declared" && term.facet === "instance" && deps.nativeNominalHoldingOf !== null) {
    const holding = deps.nativeNominalHoldingOf(deps.account, term.definition);
    if (holding.kind !== "complete") return null;
    if (holding.value === "by-reference") return "reference";
    if (holding.value === "in-place") return "native-aggregate";
  }
  if (term.kind === "optional") {
    const payload = read(term.value);
    if (payload === null) return null;
    if (payload.kind === "array" || payload.kind === "fixed-array") {
      const holding = deps.carrierHoldingOf(deps.account, payload.kind);
      return holding.kind === "complete" && holding.value === "by-reference" ? "reference-optional" : null;
    }
    const domain = optionalValueDomainOf(term, current => current === term.value ? payload : read(current),
      work => chargeWork(deps.account, work) === null);
    if (domain.kind === "resource-stop") return null;
    if (domain.kind === "optional-value") return domain.payload === "string" ? "optional-string"
      : domain.payload === "callable" ? "reference-optional" : "primitive-optional";
    if (payload.kind === "union") {
      const carrier = nativeSumCarrierOf(payload, current => deps.typeOf(current), (work, records) =>
        (chargeWork(deps.account, work) ?? chargeResultEntries(deps.account, records)) === null);
      return carrier === "reference-sum" ? "reference-optional" : carrier === "primitive-sum" ? "primitive-optional" : null;
    }
  }
  if (term.kind === "union") {
    const text = nativeStringUnionBaseOf(term, null, id => deps.typeOf(id), steps => chargeWork(deps.account, steps) === null);
    if (text === "resource-stop") return null;
    if (text !== null) return "string";
    const carrier = nativeSumCarrierOf(term, current => deps.typeOf(current), (work, records) =>
      (chargeWork(deps.account, work) ?? chargeResultEntries(deps.account, records)) === null);
    return carrier === "primitive-sum" || carrier === "reference-sum" ? carrier : null;
  }
  if (term.kind === "array") {
    const holding = deps.carrierHoldingOf(deps.account, term.kind);
    return holding.kind === "complete" && holding.value === "by-reference" ? "array-reference" : null;
  }
  if (term.kind === "callable") return "callable";
  return term.kind === "string" ? "string"
    : term.kind === "intrinsic" && term.intrinsic === "absence" ? "absence" : null;
}

function classifyValue(deps: BodyRoundDeps, type: TyId): ValueKind | "string" | "optional-string" {
  const read = (current: TyId) => {
    if (chargeWork(deps.account, 1) !== null) return null;
    const term = deps.typeOf(current);
    return accountFailure(deps.account) === null ? term : null;
  };
  const selected = nativeCarrierOf(deps.types, type, read);
  if (selected.kind === "resource-stop") return null;
  if (selected.kind === "primitive") return "primitive";
  const term = read(selected.type);
  if (term === null) return null;
  if (term.kind !== "tuple" && term.kind !== "fixed-array") return nonProductKind(deps, term, read);
  const holding = deps.carrierHoldingOf(deps.account, term.kind);
  if (holding.kind !== "complete") return null;
  if (term.kind === "fixed-array" && holding.value === "by-reference") return "array-reference";
  return holding.value === "in-place" ? inlineProductKind(deps, selected.type, term, read) : null;
}

export function valueKind(deps: BodyRoundDeps, type: TyId): ValueKind {
  const kind = classifyValue(deps, type);
  return kind === "string" ? "reference" : kind === "optional-string" ? "reference-optional" : kind;
}

export function inlineTupleSlots(deps: BodyRoundDeps, input: BodyRoundInput, projections: readonly MirPlace[],
  held: Pick<ReadonlySet<PlaceId>, "has"> | null, prepared: Map<PlaceId, StorageSlot> | null):
  DataflowResult<{ readonly slots: Map<PlaceId, StorageSlot>; readonly includesAbsence: boolean; readonly includesString: boolean }> {
  const { account } = deps;
  const { mir, tir } = input;
  const start = chargeResultEntries(account, prepared === null ? 2 : 1);
  if (start !== null) return start;
  const slots = prepared ?? new Map<PlaceId, StorageSlot>();
  let includesAbsence = false;
  let includesString = false;
  for (let position = 0; position < projections.length; position += 1) {
    const work = chargeWork(account, 3);
    if (work !== null) return work;
    const place = projections[position];
    const base = place?.base;
    if (place === undefined || base?.kind !== "place" || base.projection.kind !== "element" || base.tir.body !== tir.body
      || base.place >= place.id || slots.has(place.id))
      return bodyFrontier("A tuple projection retains its own occurrence and preceding typed parent.");
    if (held?.has(place.id) === true) continue;
    const parent = mir.places[base.place];
    const binding = parent?.base.kind === "local" ? parent.base.local : slots.get(base.place);
    const root = typeof binding === "number" ? binding : binding?.root;
    if (parent?.id !== base.place || root === undefined)
      return bodyFrontier("A tuple projection requires its actual proven inline parent and local root.");
    const slot = admitTupleProjection(deps, parent.storage, base.projection.index, place.storage);
    if (slot !== null) return slot;
    const storage = classifyValue(deps, place.storage);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    if (storage === "string" || storage === "optional-string") {
      const retain = chargeResultEntries(account, 2);
      if (retain !== null) return retain;
      slots.set(place.id, { kind: "string", root, at: base.tir, optional: storage === "optional-string", origins: null });
      includesString = true;
      includesAbsence ||= storage === "optional-string";
      continue;
    }
    const kind = storage === "primitive-optional" || storage === "absence" ? "absence"
      : storage === "primitive" || storage === "primitive-sum" || isOriginFreeProduct(storage) ? "scalar" : null;
    if (kind === null) return bodyFrontier("A tuple slot containing references requires its selected value origins.");
    const retain = chargeResultEntries(account, 2);
    if (retain !== null) return retain;
    slots.set(place.id, { kind, root });
    includesAbsence ||= kind === "absence";
  }
  return { kind: "complete", value: { slots, includesAbsence, includesString } };
}

export function staticValueKind(deps: BodyRoundDeps, type: TyId): "primitive" | "primitive-optional" | "absence" | "reference" | "reference-optional" | null {
  let kind = classifyValue(deps, type);
  if (kind === null && accountFailure(deps.account) === null) {
    const nominal = deps.sourceNominalHoldingOf(deps.account, type);
    if (nominal.kind !== "complete") return null;
    kind = nominal.value;
  }
  if (kind === "string" || kind === "callable" || kind === "array-reference") return "reference";
  if (kind === "optional-string") return "reference-optional";
  return kind === "primitive" || kind === "primitive-optional" || kind === "absence"
    || kind === "reference" || kind === "reference-optional" ? kind : null;
}

export function joinOrigins(deps: BodyRoundDeps, values: ValueOrigins, left: OriginsId, right: OriginsId,
  admit: AdmitOrigins): OriginsId | DataflowStop {
  const account = deps.account;
  const read = chargeWork(account, 2);
  if (read !== null) return read;
  const first = requirePresent(values.rows[left], { owner: "analyses/body", query: null, origin: null,
    message: "A returned value retains its actual complete Origins row." });
  const second = requirePresent(values.rows[right], { owner: "analyses/body", query: null, origin: null,
    message: "A returned value retains its actual complete Origins row." });
  if (left === right || second.kind === "complete" && second.producers.length === 0 && !second.includesAbsence) return left;
  if (first.kind === "complete" && first.producers.length === 0 && !first.includesAbsence) return right;
  const leftBoundaries = first.kind === "open" ? first.boundaries : noBoundaries;
  const rightBoundaries = second.kind === "open" ? second.boundaries : noBoundaries;
  const admission = chargeWork(account, first.producers.length + second.producers.length + leftBoundaries.length + rightBoundaries.length);
  if (admission !== null) return admission;
  const producers = unionCount(first.producers, second.producers);
  const boundaries = unionCount(leftBoundaries, rightBoundaries);
  if (producers === first.producers.length && boundaries === leftBoundaries.length && (first.includesAbsence || !second.includesAbsence)) return left;
  if (producers === second.producers.length && boundaries === rightBoundaries.length && (second.includesAbsence || !first.includesAbsence)) return right;
  const count = producers + boundaries;
  const alternatives = admit(count, false);
  if (alternatives !== null) return alternatives;
  const growth = chargeWork(account, count) ?? chargeResultEntries(account, count + (boundaries === 0 ? 0 : 1));
  if (growth !== null) return growth;
  return internValue(deps, values, mergeReferences(first.producers, second.producers), first.includesAbsence || second.includesAbsence,
    boundaries === 0 ? noBoundaries : mergeReferences(leftBoundaries, rightBoundaries), admit);
}

export function projectOrigins(deps: BodyRoundDeps, values: ValueOrigins, source: Origins,
  absence: boolean, admit: AdmitOrigins, project: (reference: BoundProducerId) => BoundProducerId | DataflowStop): OriginsId | DataflowStop {
  const stop = admit(source.producers.length, false) ?? chargeResultEntries(deps.account, 1 + source.producers.length);
  if (stop !== null) return stop;
  const projected: BoundProducerId[] = [];
  for (let index = 0; index < source.producers.length; index += 1) {
    const paid = chargeWork(deps.account, 1);
    if (paid !== null) return paid;
    const actual = requirePresent(source.producers[index], { owner: "analyses/body", query: null, origin: null,
      message: "A reference projection retains every actual receiver producer." });
    const mapped = project(actual);
    if (typeof mapped !== "number") return mapped;
    projected.push(mapped);
  }
  const ordered = orderedRows(projected, (left, right) => left - right, deps.account);
  return ordered.kind !== "complete" ? ordered : internValue(deps, values, ordered.value, absence,
    source.kind === "open" ? source.boundaries : noBoundaries, admit);
}

export function presentOrigins(deps: BodyRoundDeps, values: ValueOrigins, id: OriginsId, admit: AdmitOrigins): OriginsId | DataflowStop {
  const paid = chargeWork(deps.account, 1);
  if (paid !== null) return paid;
  const source = requirePresent(values.rows[id], { owner: "analyses/body", query: null, origin: null,
    message: "A checked value retains the Origins of its actual saved reference." });
  if (!source.includesAbsence) return id;
  return internValue(deps, values, source.producers, false, source.kind === "open" ? source.boundaries : noBoundaries, admit);
}


export function appliedOrigins(deps: BodyRoundDeps, values: ValueOrigins, value: AppliedOriginsValue,
  admit: AdmitOrigins, readBoundary: ReadCallBoundary, createdReturn: CompletionImage): OriginsId | DataflowStop {
  const read = chargeWork(deps.account, 1);
  if (read !== null) return read;
  const created = value.callee.length === 0 ? null : createdReturn;
  if (value.callee.length !== 0 && created === null)
    return bodyFrontier("BodyAnalysis requires the actual created or open call-result Origins producer.");
  const alternatives = admit(value.caller.length, false);
  if (alternatives !== null) return alternatives;
  const growth = chargeWork(deps.account, value.caller.length) ?? chargeResultEntries(deps.account, value.caller.length);
  if (growth !== null) return growth;
  const producers: BoundProducerId[] = [];
  let includesCreated = false;
  for (const reference of value.caller) {
    producers.push(reference.producer);
    includesCreated ||= reference.producer === created;
  }
  if (typeof created === "function") {
    const setup = chargeResultEntries(deps.account, 1 + producers.length) ?? chargeWork(deps.account, producers.length);
    if (setup !== null) return setup;
    const seen = new Set(producers);
    for (let index = 0; index < value.callee.length; index++) {
      const pull = chargeWork(deps.account, 1);
      if (pull !== null) return pull;
      const reference = value.callee[index];
      if (reference === undefined) return bodyFrontier("A selected result retains each applied producer alternative.");
      const mapped = created(reference);
      if (typeof mapped !== "number") return mapped;
      if (seen.has(mapped)) continue;
      const keep = admit(producers.length + 1, false) ?? chargeResultEntries(deps.account, 2);
      if (keep !== null) return keep;
      seen.add(mapped);
      producers.push(mapped);
    }
  } else if (created !== null && !includesCreated) {
    const retained = admit(producers.length + 1, false) ?? chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
    if (retained !== null) return retained;
    producers.push(created);
  }
  const sorted = orderedRows(producers, (left, right) => left - right, deps.account);
  if (sorted.kind !== "complete") return sorted;
  if (value.boundaries.length === 0) return internValue(deps, values, sorted.value, value.includesAbsence, noBoundaries, admit);
  const setup = chargeResultEntries(deps.account, 1);
  if (setup !== null) return setup;
  const opened = new Set<OpenBoundaryId>();
  for (let index = 0; index < value.boundaries.length; index += 1) {
    const step = chargeWork(deps.account, 1);
    if (step !== null) return step;
    const reference = requirePresent(value.boundaries[index], { owner: "analyses/body", query: null, origin: null,
      message: "Applied open Origins retain each actual boundary reference." });
    const mapped = readBoundary(reference);
    if (typeof mapped !== "number") return mapped;
    if (opened.has(mapped)) continue;
    const keep = chargeResultEntries(deps.account, 1);
    if (keep !== null) return keep;
    opened.add(mapped);
  }
  const retain = chargeWork(deps.account, opened.size) ?? chargeResultEntries(deps.account, 1 + opened.size);
  if (retain !== null) return retain;
  const boundaries = orderedRows([...opened], (left, right) => left - right, deps.account);
  return boundaries.kind !== "complete" ? boundaries : internValue(deps, values, sorted.value, value.includesAbsence, boundaries.value, admit);
}
