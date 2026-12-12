import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { LocalId, OriginsId, PlaceId } from "../../ids/contract.js";
import type { FieldInputSubject, Summary } from "../../ir-facts/contract.js";
import type { MirTerminator } from "../../ir-mir/contract.js";
import type { BodyRoundDeps } from "./contract.js";
import { capturedFieldInput, scalarArgument } from "./calls.js";
import type { ReceivedNeed, FormedInput, FormedInputs, ReceivedHandle } from "./created-results.js";
import { visitSavedFieldInputs } from "./created-results.js";
import { bodyFrontier } from "./places.js";

export type PhysicalSlot = LocalId | "carried" | `cleanup:${number}`;
export type InputKey = FormedInput | "callable-receiver";
export type InputSlot = { readonly holder: PhysicalSlot; readonly input: InputKey };
export type FieldSlot = PhysicalSlot | InputSlot | `entry:${number}`;
export type SlotIndex = Map<PhysicalSlot, Map<InputKey, InputSlot>>;
type State<Value> = ReadonlyMap<FieldSlot, Value> | null;

function hasInput(inputs: FormedInputs | null, subject: FormedInput["subject"]): boolean {
  return inputs?.has(subject) === true;
}

function actualInputPlace(deps: BodyRoundDeps, call: Extract<MirTerminator, { readonly kind: "call" }>, source: FieldInputSubject):
  DataflowResult<PlaceId | null> {
  if (source.kind === "capture") {
    const capture = capturedFieldInput(deps, call, source.index);
    return capture.kind === "complete" ? { kind: "complete", value: capture.value.place } : capture;
  }
  const operand = source.kind === "parameter" ? scalarArgument(deps, call, source.index) : null;
  if (operand !== null && operand.kind !== "complete") return operand;
  const location = operand?.value ?? call.receiver;
  return { kind: "complete", value: location?.kind === "place" ? location.place : null };
}

export function returnedReceiverPlace(deps: BodyRoundDeps, call: Extract<MirTerminator, { readonly kind: "call" }>,
  summary: Summary, origin: OriginsId):
  DataflowResult<PlaceId | null> {
  const paid = chargeWork(deps.account, 1);
  if (paid !== null) return paid;
  const target = summary.arena.origins[origin];
  if (target?.kind !== "complete" || target.includesAbsence) return bodyFrontier("A bound callable retains its actual nonabsent receiver.");
  let selected: PlaceId | null = null;
  for (const identity of target.producers) {
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    const bound = summary.arena.boundProducers[identity];
    const source = bound === undefined ? undefined : summary.arena.producers[bound.producer];
    if (source?.path !== null || source.kind !== "receiver" && source.kind !== "parameter" && source.kind !== "capture")
      return { kind: "complete", value: null };
    const place = actualInputPlace(deps, call, source);
    if (place.kind !== "complete" || place.value === null) return place;
    if (selected !== null && selected !== place.value)
      return bodyFrontier("Distinct saved receiver alternatives require their separate evaluated holdings.");
    selected = place.value;
  }
  return { kind: "complete", value: selected };
}

export function receivedInputs(deps: BodyRoundDeps, call: Extract<MirTerminator, { readonly kind: "call" }>, factory: Summary,
  handle: ReceivedHandle, fields: readonly ReceivedNeed[]): DataflowResult<FormedInputs | null> {
  const keep = chargeResultEntries(deps.account, 1);
  if (keep !== null) return keep;
  const inputs = new Map<FormedInput["subject"], FormedInput>();
  for (let index = 0; index < fields.length; index++) {
    const paid = chargeWork(deps.account, 3);
    if (paid !== null) return paid;
    const field = fields[index];
    if (field === undefined) return bodyFrontier("A received field requirement retains its saved input slot.");
    if (field.kind === "cell") continue;
    const slot: FormedInput["subject"] = field.input.kind === "receiver" ? "receiver" : field.input.kind === "capture" ? `capture:${field.input.index}` : field.input.index;
    const stopped = visitSavedFieldInputs(deps, factory, handle, field.input, source => {
      const actual = actualInputPlace(deps, call, source);
      if (actual.kind !== "complete") return actual;
      const place = actual.value;
      if (place === null) return bodyFrontier("A returned handle requires the evaluated reference of its selected factory input.");
      const before = inputs.get(slot);
      if (before !== undefined) return before.place === place ? null : bodyFrontier("A saved input must retain all of its distinct evaluated alternatives.");
      const retain = chargeResultEntries(deps.account, 2);
      if (retain !== null) return retain;
      inputs.set(slot, { place, subject: slot });
      return null;
    });
    if (stopped !== null) return stopped;
  }
  return { kind: "complete", value: inputs };
}

export function formedInputs(deps: BodyRoundDeps, call: Extract<MirTerminator, { readonly kind: "call" }>, summary: Summary):
  DataflowResult<FormedInputs | null> {
  const header = chargeWork(deps.account, 1);
  if (header !== null) return header;
  let inputs: Map<FormedInput["subject"], FormedInput> | null = null;
  const points = summary.initialization.points;
  for (let position = 0; position < points.length; position++) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const point = points[position];
    if (point?.kind !== "field-need") continue;
    if (point.subject.kind === "capture")
      return bodyFrontier("A native handle formation without lexical capture transport cannot bind a captured field input.");
    const slot = point.subject.kind === "parameter" ? point.subject.index : "receiver";
    if (hasInput(inputs, slot)) continue;
    const actual = slot === "receiver" ? null : scalarArgument(deps, call, slot);
    if (actual !== null && actual.kind !== "complete") return actual;
    const operand = actual === null ? call.receiver : actual.value;
    if (operand?.kind !== "place") return bodyFrontier("A delayed field requirement retains its evaluated reference input.");
    const keep = chargeResultEntries(deps.account, inputs === null ? 3 : 2);
    if (keep !== null) return keep;
    if (inputs === null) inputs = new Map();
    inputs.set(slot, { place: operand.place, subject: slot });
  }
  return { kind: "complete", value: inputs };
}

export function updateInputSlots<Value extends object>(account: DataflowAccount, slots: SlotIndex,
  before: State<Value>, after: State<Value>, source: PhysicalSlot | undefined, target: PhysicalSlot | undefined,
  consume: boolean, forming: { readonly inputs: FormedInputs; readonly sampled: (place: PlaceId) => DataflowResult<Value> } | null):
  DataflowResult<State<Value>> {
  const sources = source === undefined ? undefined : slots.get(source);
  let targets = target === undefined ? undefined : slots.get(target);
  let changed: Map<FieldSlot, Value> | null = null;
  const set = (slot: InputSlot, value: Value | undefined): DataflowStop | null => {
    const current = changed ?? after;
    if (current?.get(slot) === value) return null;
    if (changed === null) {
      const size = after?.size ?? 0;
      const copy = chargeWork(account, size) ?? chargeResultEntries(account, size + 1);
      if (copy !== null) return copy;
      changed = new Map(after);
    }
    if (value === undefined) changed.delete(slot);
    else {
      const entry = changed.has(slot) ? null : chargeResultEntries(account, 1);
      if (entry !== null) return entry;
      changed.set(slot, value);
    }
    return null;
  };
  const install = (input: InputKey, value: Value): DataflowStop | null => {
    if (target === undefined) return null;
    let slot = targets?.get(input);
    if (slot === undefined) {
      const keep = chargeResultEntries(account, targets === undefined ? 4 : 2);
      if (keep !== null) return keep;
      if (targets === undefined) slots.set(target, targets = new Map());
      slot = { holder: target, input };
      targets.set(input, slot);
    }
    return set(slot, value);
  };
  if (targets !== undefined) for (const [input, slot] of targets) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    if (typeof input === "string" ? forming?.inputs.has(input) : forming?.inputs.get(input.subject) === input) continue;
    const from = sources?.get(input);
    const stop = set(slot, from === undefined ? undefined : before?.get(from));
    if (stop !== null) return stop;
  }
  if (forming !== null) {
    for (const input of forming.inputs.values()) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const held = forming.sampled(input.place);
      if (held.kind !== "complete") return held;
      const stop = install(input.subject === "callable-receiver" ? input.subject : input, held.value);
      if (stop !== null) return stop;
    }
  } else if (sources !== undefined) for (const [input, slot] of sources) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const held = before?.get(slot);
    if (held === undefined) continue;
    const stop = (targets?.has(input) === true ? null : install(input, held)) ?? (consume ? set(slot, undefined) : null);
    if (stop !== null) return stop;
  }
  const result: State<Value> = changed ?? after;
  return { kind: "complete", value: result?.size === 0 ? null : result };
}
