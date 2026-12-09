import type { DataflowStop } from "../../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BoundProducerId, LocalId, OpenBoundaryId, OriginsId, ProducerId, SigId, TyId, ValueContextId } from "../../ids/contract.js";
import { openBoundaryId, producerId, valueContextId } from "../../ids/index.js";
import type { AppliedSubject, AppliedSummary, CallbackExchange, CallResultOrigin, EffectPaths, OpenBoundary, OpenBoundaryRef, ParameterSlot, Producer, RelationalArena, RelationalOwner, Summary, ValueContext } from "../../ir-facts/contract.js";
import type { MirTerminator } from "../../ir-mir/contract.js";
import type { Signature, TypeTerm } from "../../ir-types/contract.js";
import type { BodyRoundDeps, BodyRoundInput } from "./contract.js";
import { bodyFrontier } from "./places.js";
import { completionOriginAt, iteratorCompletion } from "./created-results.js";

type Call = Extract<MirTerminator, { readonly kind: "call" }>;
export type ReadCallBoundary = (reference: OpenBoundaryRef) => OpenBoundaryId | DataflowStop;

export const noCallBoundary: ReadCallBoundary = () => bodyFrontier("BodyAnalysis requires the actual created or open call-result Origins producer.");

interface CallBoundaryRows {
  readonly kind: "applied";
  readonly context: ValueContextId;
  readonly subject: ProducerId;
  readonly mapped: Map<OpenBoundaryId, OpenBoundaryId>;
}

interface ValueBoundaryRows {
  readonly kind: "value";
  readonly context: ValueContextId;
  readonly boundary: OpenBoundaryId;
  readonly returned: OriginsId;
  readonly thrown: OriginsId;
}

export type ResultOrigins = (producer: ProducerId, boundary: OpenBoundaryId, includesAbsence: boolean) => OriginsId | DataflowStop;

type Access = "read" | "write";
type Formal = "receiver" | "parameter" | "capture";

function effectKey(access: Access, kind: Formal, index: number): string {
  return `${access}:${kind}:${index}`;
}

type IncomingEffect = Extract<Producer, { readonly kind: Formal }>;
type Callback = Extract<CallbackExchange, { readonly kind: "known" }>;

interface ReachedValueCall {
  readonly output: ValueBoundaryRows;
  readonly subject: OriginsId;
  readonly signature: SigId;
  readonly provided: number;
  readonly at: Extract<Callback["at"], { readonly kind: "body" }>;
  readonly context: ValueContext;
  readonly firstLocalBound: number;
}

export function openCallTransport(deps: BodyRoundDeps, input: BodyRoundInput, producers: Producer[], boundaries: OpenBoundary[], contexts: ValueContext[],
  admit: (records: number, references: number) => DataflowStop | null, firstScalarArray: number, endScalarArrays: number,
  signature: Signature, capturedEntries: readonly { readonly local: LocalId }[]) {
  const { account } = deps;
  let calls: Map<Call, CallBoundaryRows | ValueBoundaryRows> | null = null;
  let effects: Map<string, Set<OpenBoundaryId>> | null = null;
  function reserveContext(): ValueContextId {
    const context = valueContextId(contexts.length);
    contexts.length += 1;
    return context;
  }
  function read(block: BlockId, operation: Call, summary: Summary, settled: ValueContextId | null, reference: OpenBoundaryRef): OpenBoundaryId | DataflowStop {
    const inspect = chargeWork(account, 1);
    if (inspect !== null) return inspect;
    if (reference.owner.kind === "body") {
      if (reference.owner.execution !== input.execution || boundaries[reference.boundary]?.id !== reference.boundary)
        return bodyFrontier("An applied local boundary belongs to the actual caller arena.");
      return reference.boundary;
    }
    if (reference.owner.key !== summary.key)
      return bodyFrontier("An applied foreign boundary belongs to the actual selected Summary.");
    const previous = calls?.get(operation);
    if (previous?.kind === "value") return bodyFrontier("A callable-value boundary does not borrow a declared or executed Summary.");
    if (previous !== undefined && settled !== null && previous.context !== settled)
      return bodyFrontier("An opaque invocation retains the context of that actual call.");
    const retained = previous?.mapped.get(reference.boundary);
    if (retained !== undefined) return retained;
    const source = summary.arena.boundaries[reference.boundary];
    const subject = source === undefined ? undefined : summary.arena.producers[source.subject];
    if (source?.id !== reference.boundary || source.kind !== "opaque-invocation" || source.owner !== null
      || subject?.kind !== "shared" && subject?.kind !== "open-call-result")
      return bodyFrontier("A call requires the actual subject transport for this open boundary.");
    if (input.mir.bindings.kind !== "instantiated") return bodyFrontier("An executed call retains the caller's actual concrete binding environment.");
    const reserve = previous === undefined && settled === null ? 1 : 0;
    const room = admit((previous === undefined ? 2 : 1) + reserve, 1)
      ?? chargeResultEntries(account, 3 + (previous === undefined ? 6 : 0) + (calls === null ? 1 : 0) + reserve);
    if (room !== null) return room;
    let rows = previous;
    if (rows === undefined) {
      const id = producerId(producers.length);
      const selected = operation.callee;
      if (selected.kind === "accessor") {
        const paid = chargeWork(account, 2) ?? chargeResultEntries(account, 2);
        if (paid !== null) return paid;
      }
      const iterator = selected.kind === "iterator" ? iteratorCompletion(account, selected, block, summary.key) : null;
      if (iterator !== null && iterator.kind !== "iterator") return iterator;
      const callee: CallResultOrigin["callee"] = iterator ?? (selected.kind === "direct"
        ? { kind: "direct", definition: selected.resolution.decision.api.declaration } : selected.kind === "accessor"
          ? { kind: "accessor", role: selected.role, definition: selected.endpoint.declaration, block } : { kind: "indirect" });
      const context = settled ?? reserveContext();
      producers.push({ id, kind: "open-call-result", path: null, at: operation.tir, exit: "return", callee });
      rows = { kind: "applied", context, subject: id, mapped: new Map() };
      calls ??= new Map();
      calls.set(operation, rows);
    }
    const id = openBoundaryId(boundaries.length);
    boundaries.push({ id, kind: source.kind, at: { kind: "node", node: { kind: "body", value: operation.tir } },
      subject: rows.subject, owner: null, bindings: input.mir.bindings.bindings, context: rows.context, detail: source.detail });
    rows.mapped.set(reference.boundary, id);
    return id;
  }
  function value(operation: Call, readResult: () => "scalar" | "reference" | "optional" | DataflowStop, empty: OriginsId,
    origins: ResultOrigins): ValueBoundaryRows | DataflowStop {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const previous = calls?.get(operation);
    if (previous !== undefined) {
      if (previous.kind !== "value") return bodyFrontier("A callable-value boundary cannot reuse a selected Summary boundary.");
      return previous;
    }
    if (operation.callee.kind !== "indirect" || input.mir.bindings.kind !== "instantiated")
      return bodyFrontier("An opaque callable invocation retains the actual evaluated call and concrete caller bindings.");
    const result = readResult();
    if (typeof result !== "string") return result;
    const room = chargeWork(account, 2) ?? admit(result === "scalar" ? 3 : 4, 1)
      ?? chargeResultEntries(account, (result === "scalar" ? 11 : 14) + (calls === null ? 1 : 0));
    if (room !== null) return room;
    const context = reserveContext();
    const id = openBoundaryId(boundaries.length);
    const subject = producerId(producers.length);
    const callee: CallResultOrigin["callee"] = { kind: "indirect" };
    producers.push({ id: subject, kind: "open-call-result", path: null, at: operation.tir, exit: "unwind", callee });
    boundaries.push({ id, kind: "opaque-invocation", at: { kind: "node", node: { kind: "body", value: operation.tir } },
      subject, owner: null, bindings: input.mir.bindings.bindings, context,
      detail: "The evaluated callable has no independently completed execution authority." });
    const thrown = origins(subject, id, true);
    if (typeof thrown !== "number") return thrown;
    let returned = empty;
    if (result !== "scalar") {
      const completed = producerId(producers.length);
      producers.push({ id: completed, kind: "open-call-result", path: null, at: operation.tir, exit: "return", callee });
      const origin = origins(completed, id, result === "optional");
      if (typeof origin !== "number") return origin;
      returned = origin;
    }
    const ready: ValueBoundaryRows = { kind: "value", context, boundary: id, returned, thrown };
    (calls ??= new Map()).set(operation, ready);
    return ready;
  }
  function affected(access: Access, subject: IncomingEffect, boundary: OpenBoundaryId): DataflowStop | null {
    return affectedSlot(access, subject.kind, subject.kind === "receiver" ? 0 : subject.index, boundary);
  }
  function affectedSlot(access: Access, kind: Formal, index: number, boundary: OpenBoundaryId): DataflowStop | null {
    const key = effectKey(access, kind, index);
    const current = effects?.get(key);
    if (current?.has(boundary) === true) return null;
    const room = admit(0, 1) ?? chargeResultEntries(account, 1 + (current === undefined ? 2 : 0) + (effects === null ? 1 : 0));
    if (room !== null) return room;
    effects ??= new Map();
    const selected = current ?? new Set<OpenBoundaryId>();
    if (current === undefined) effects.set(key, selected);
    selected.add(boundary);
    return null;
  }
  function retainValueCall(proof: ReachedValueCall, arena: RelationalArena,
    append: (callback: Callback) => DataflowStop | null,
    retain: (origins: OriginsId, boundary: OpenBoundaryId) => DataflowStop | null): DataflowStop | null {
    const { output, at, context } = proof;
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const origins = arena.origins[proof.subject];
    if (origins?.kind !== "complete" || origins.includesAbsence || origins.producers.length === 0)
      return bodyFrontier("An invoked callable needs its actual nonempty, present reaching value producers.");
    const ownerRoom = chargeResultEntries(account, 2);
    if (ownerRoom !== null) return ownerRoom;
    const owner: RelationalOwner = { kind: "summary", key: { kind: "body", execution: input.execution } };
    const readIncoming = (id: BoundProducerId): IncomingEffect | null => {
      const bound = arena.boundProducers[id];
      const subject = bound === undefined ? undefined : arena.producers[bound.producer];
      return subject?.kind === "parameter" || subject?.kind === "receiver" || subject?.kind === "capture" ? subject : null;
    };
    for (let index = 0; index < origins.producers.length; index += 1) {
      const paid = chargeWork(account, 3);
      if (paid !== null) return paid;
      const id = origins.producers[index];
      if (id === undefined) return bodyFrontier("An invoked callable's reaching producer vector is dense.");
      const bound = arena.boundProducers[id];
      const subject = bound === undefined ? undefined : arena.producers[bound.producer];
      if (id >= proof.firstLocalBound || bound?.id !== id || bound.context !== 0 || subject?.path !== null
        || subject.kind !== "parameter" && subject.kind !== "receiver" && subject.kind !== "capture")
        return bodyFrontier("An indirect invocation needs its actual given callable subject or completed creator transport.");
      const reserve = admit(0, 5) ?? chargeResultEntries(account, 3);
      if (reserve !== null) return reserve;
      const effect = affected("read", subject, output.boundary) ?? affected("write", subject, output.boundary);
      if (effect !== null) return effect;
      const recorded = append({ kind: "known", subject: { owner, producer: id }, at, signature: proof.signature, provided: proof.provided,
        context: context.id, result: output.returned, thrown: output.thrown, handle: null, timing: "synchronous", shared: [] });
      if (recorded !== null) return recorded;
    }
    for (let index = 0; index < context.arguments.length; index += 1) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      const argument = context.arguments[index];
      if (argument?.kind !== "provided") continue;
      const value = arena.origins[argument.origins];
      if (value?.kind === "open") return bodyFrontier("An open callable needs the actual reachable footprint of its open argument.");
      if (value === undefined || value.producers.length === 0) continue;
      for (let position = 0; position < value.producers.length; position += 1) {
        const admitted = chargeWork(account, 3);
        if (admitted !== null) return admitted;
        const id = value.producers[position];
        if (id === undefined) return bodyFrontier("An actual callback argument retains dense reaching Origins.");
        const subject = readIncoming(id);
        if (subject !== null) {
          const effect = affected("read", subject, output.boundary) ?? affected("write", subject, output.boundary);
          if (effect !== null) return effect;
        }
      }
      const retained = retain(argument.origins, output.boundary);
      if (retained !== null) return retained;
    }
    return null;
  }
  function immutableStringFormal(summary: Summary, slot: ParameterSlot | null): boolean | DataflowStop {
    if (slot?.kind !== "parameter") return false;
    const admitted = chargeWork(account, 2);
    if (admitted !== null) return admitted;
    const parameter = deps.signatureOf(summary.signature).parameters[slot.index];
    if (parameter?.passing !== "by-value") return false;
    return immutableString(parameter.type);
  }
  function immutableString(storage: TyId): boolean | DataflowStop {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const type = deps.typeOf(storage);
    if (type.kind === "string") return true;
    if (type.kind !== "optional") return false;
    const payload = chargeWork(account, 1);
    return payload ?? (deps.typeOf(type.value).kind === "string");
  }
  function copiedScalar(term: TypeTerm): boolean {
    return term.kind === "primitive" || term.kind === "enum" || term.kind === "string" || term.kind === "literal";
  }
  function possibleValue(access: Access, kind: Formal, index: number, boundary: OpenBoundaryId, storage: TyId): DataflowStop | null {
    const paid = chargeWork(account, 1);
    if (paid !== null) return paid;
    const term = deps.typeOf(storage);
    if (copiedScalar(term)) return null;
    if (term.kind === "optional") {
      const payload = chargeWork(account, 1);
      if (payload !== null) return payload;
      if (copiedScalar(deps.typeOf(term.value))) return null;
    }
    return affectedSlot(access, kind, index, boundary);
  }
  function affectPossibleAliases(access: Access, boundary: OpenBoundaryId, arena: RelationalArena): DataflowStop | null {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const entry = arena.contexts[0];
    if (entry === undefined) return bodyFrontier("An open caller effect needs its actual entry context.");
    if (entry.receiver !== null) {
      const retained = affectedSlot(access, "receiver", 0, boundary);
      if (retained !== null) return retained;
    }
    for (let index = 0; index < entry.arguments.length; ++index) {
      const step = chargeWork(account, 2);
      if (step !== null) return step;
      if (entry.arguments[index]?.kind !== "provided") continue;
      const formal = signature.parameters[index];
      if (formal === undefined) return bodyFrontier("A supplied argument needs its actual entry formal.");
      const retained = formal.passing === "by-value" ? possibleValue(access, "parameter", index, boundary, formal.type)
        : affectedSlot(access, "parameter", index, boundary);
      if (retained !== null) return retained;
    }
    for (let position = 0; position < entry.captures.length; ++position) {
      const step = chargeWork(account, 1);
      if (step !== null) return step;
      const capture = entry.captures[position];
      if (capture === undefined) return bodyFrontier("An entry capture needs its actual binding.");
      if ("location" in capture) {
        const retained = affectedSlot(access, "capture", capture.index, boundary);
        if (retained !== null) return retained;
        continue;
      }
      const paid = chargeWork(account, 2);
      if (paid !== null) return paid;
      const captured = capturedEntries[capture.index];
      const local = captured === undefined ? undefined : input.mir.locals[captured.local];
      if (local === undefined) return bodyFrontier("A copied capture needs its actual entry storage.");
      const retained = possibleValue(access, "capture", capture.index, boundary, local.storage);
      if (retained !== null) return retained;
    }
    return null;
  }
  function retainEffect(access: Access, paths: EffectPaths, values: readonly AppliedSubject[], applied: AppliedSummary,
    slot: ParameterSlot | null,
    arena: RelationalArena, readBoundary: ReadCallBoundary): DataflowStop | null {
    if (paths.kind !== "open") return null;
    const keep = chargeResultEntries(account, 1);
    if (keep !== null) return keep;
    const owner: RelationalOwner = { kind: "summary", key: applied.source.key };
    for (let index = 0; index < paths.boundaries.length; index += 1) {
      const read = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (read !== null) return read;
      const source = paths.boundaries[index];
      if (source === undefined) return bodyFrontier("An open parameter effect retains every actual boundary.");
      const boundary = readBoundary({ owner, boundary: source });
      if (typeof boundary !== "number") return boundary;
      for (let position = 0; position < values.length; position += 1) {
        const step = chargeWork(account, 1);
        if (step !== null) return step;
        const value = values[position];
        const origin = value?.kind === "caller" && value.value.owner.kind === "body" && value.value.owner.execution === input.execution
          ? arena.origins[value.value.origins] : undefined;
        if (origin?.kind === "open") {
          const immutable = immutableStringFormal(applied.source, slot);
          if (typeof immutable !== "boolean") return immutable;
          if (immutable) continue;
          const aliases = affectPossibleAliases(access, boundary, arena);
          if (aliases !== null) return aliases;
        }
        if (origin === undefined) return bodyFrontier("An open effect requires the actual qualified caller subjects it could affect.");
        for (let alternative = 0; alternative < origin.producers.length; alternative += 1) {
          const read = chargeWork(account, 3);
          if (read !== null) return read;
          const reference = origin.producers[alternative];
          const bound = reference === undefined ? undefined : arena.boundProducers[reference];
          const subject = bound === undefined ? undefined : arena.producers[bound.producer];
          if (completionOriginAt(input.execution.instance.body, subject) === "immutable-call-result") {
            if (subject?.kind === "immutable-string" || origin.kind === "open") continue;
            const immutable = immutableStringFormal(applied.source, slot);
            if (typeof immutable !== "boolean") return immutable;
            if (!immutable) {
              const aliases = affectPossibleAliases(access, boundary, arena);
              if (aliases !== null) return aliases;
            }
            continue;
          }
          if (subject?.kind === "allocation" && subject.id >= firstScalarArray && subject.id < endScalarArrays) {
            const local = chargeWork(account, 2);
            if (local !== null) return local;
            if (subject === producers[subject.id] && subject.path === null && bound?.context === 0) continue;
          }
          if (subject?.kind !== "receiver" && subject?.kind !== "parameter" && subject?.kind !== "capture")
            return bodyFrontier("An open call effect requires the actual caller-owned formal or captured object.");
          const retained = affected(access, subject, boundary);
          if (retained !== null) return retained;
        }
      }
    }
    return null;
  }
  return {
    contextOf: (operation: Call): ValueContextId | DataflowStop | null =>
      chargeWork(account, 1) ?? calls?.get(operation)?.context ?? null,
    forCall: (block: BlockId, operation: Call, summary: Summary, settled: ValueContextId | null): ReadCallBoundary | DataflowStop => {
      if (summary.arena.boundaries.length === 0 && boundaries.length === 0) return noCallBoundary;
      const keep = chargeResultEntries(account, 1);
      return keep ?? (reference => read(block, operation, summary, settled, reference));
    },
    value,
    retainValueCall,
    valueAt: (operation: Call): ValueBoundaryRows | null => {
      const row = calls?.get(operation);
      return row?.kind === "value" ? row : null;
    },
    retainEffects: (applied: AppliedSummary, arena: RelationalArena, readBoundary: ReadCallBoundary): DataflowStop | null => {
      for (let position = 0; position < applied.parameters.length; position += 1) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const parameter = applied.parameters[position];
        if (parameter === undefined) return bodyFrontier("A call retains its actual applied parameter effects.");
        const stopped = retainEffect("read", parameter.source.reads, parameter.values, applied, parameter.source.slot, arena, readBoundary)
          ?? retainEffect("write", parameter.source.writes, parameter.values, applied, parameter.source.slot, arena, readBoundary);
        if (stopped !== null) return stopped;
      }
      for (let position = 0; position < applied.captures.length; position += 1) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const capture = applied.captures[position];
        if (capture === undefined) return bodyFrontier("A call retains its actual applied capture effects.");
        const stopped = retainEffect("read", capture.source.reads, capture.values, applied, null, arena, readBoundary)
          ?? retainEffect("write", capture.source.writes, capture.values, applied, null, arena, readBoundary);
        if (stopped !== null) return stopped;
      }
      return null;
    },
    effectsOf: (access: Access, kind: Formal, index: number): ReadonlySet<OpenBoundaryId> | null =>
      effects === null ? null : effects.get(effectKey(access, kind, index)) ?? null,
  };
}

export type OpenCallTransport = ReturnType<typeof openCallTransport>;
