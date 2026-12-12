import type { DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import { requirePresent } from "../../diag/index.js";
import type { BlockId, BoundProducerId, LocalId, NodeId, PlaceId, SourceNodeRef } from "../../ids/contract.js";
import { boundProducerId, producerId, valueContextId } from "../../ids/index.js";
import type { BoundProducer, CaptureLocation, LogicalCellRow, Producer, RelationalArena, Summary } from "../../ir-facts/contract.js";
import type { MirTerminator } from "../../ir-mir/contract.js";
import type { TirSyntaxOccurrence } from "../../ir-tir/contract.js";
import type { BodyRoundDeps, BodyRoundInput } from "./contract.js";
import type { CallCaptureTransport, SelectedCall } from "./calls.js";
import type { StorageLive, StorageReach } from "./storage.js";
import { lexicalCapturePlace } from "./initialization.js";
import { solveStorageLive } from "./storage.js";
import { bodyFrontier, readLocal } from "./places.js";

type CaptureArena = Pick<RelationalArena, "contexts" | "origins"> & {
  readonly cells: LogicalCellRow[];
  readonly producers: Producer[];
  readonly boundProducers: BoundProducer[];
};
type AdmitCaptures = (limit: "maximumRelationalRecordsPerBody" | "maximumRelationalReferencesPerBody",
  size: number, retained?: number) => DataflowStop | null;

export function capturesAt(calls: ReadonlyMap<BlockId, readonly CallCaptureTransport[]>, block: BlockId,
  operation: Extract<MirTerminator, { readonly kind: "call" }>): readonly CallCaptureTransport[] {
  if (operation.callee.kind === "indirect") return calls.get(block) ?? [];
  if (operation.callee.kind !== "body") return [];
  return requirePresent(calls.get(block), { owner: "analyses/body", query: null, origin: operation.origin,
    message: "An executing body call retains its actual prepared capture inventory." });
}

export function prepareCallCaptures(deps: BodyRoundDeps, input: BodyRoundInput, arena: CaptureArena,
  source: ReadonlyMap<NodeId, TirSyntaxOccurrence>, entry: readonly StorageReach[], reachable: readonly boolean[],
  selected: ReadonlyMap<BlockId, SelectedCall> | null, capturedLocals: ReadonlyMap<number, CaptureLocation>,
  cellLocals: number[], bounded: AdmitCaptures, contextReferences: number):
  DataflowResult<{ readonly calls: ReadonlyMap<BlockId, readonly CallCaptureTransport[]>;
    readonly references: number }> {
  const { account } = deps;
  const prior = accountFailure(account) ?? chargeWork(account, 1);
  if (prior !== null) return prior;
  const setup = chargeWork(account, input.mir.blocks.length) ?? chargeResultEntries(account, 2);
  if (setup !== null) return setup;
  const { execution, mir, tir } = input;
  const { cells, producers, boundProducers } = arena;
  const calls = new Map<BlockId, readonly CallCaptureTransport[]>();
  const callerCaptures = new Map<LocalId, CaptureLocation>();
  let callerLocalSubjects: Map<LocalId, BoundProducerId> | null = null;
  let localSlots: readonly StorageLive[] | null = null;
  for (const block of mir.blocks) {
    if (reachable[block.id] !== true || entry[block.id] === null) continue;
    const terminator = block.terminator;
    if (terminator.kind !== "call") continue;
    const direct = terminator.callee.kind === "body" ? terminator.callee.captures : null;
    let managed: Summary | null = null;
    if (terminator.callee.kind === "indirect" && selected !== null) {
      const inspect = chargeWork(account, 2);
      if (inspect !== null) return inspect;
      const summary = selected.get(block.id);
      if (summary === undefined || !("arena" in summary) || summary.captures.length === 0) continue;
      managed = summary;
    } else if (direct === null) continue;
    const growth = chargeWork(account, managed === null ? 1 : 3) ?? chargeResultEntries(account, 2);
    if (growth !== null) return growth;
    const environment = managed?.arena.contexts[0]?.captures;
    const empty = managed === null ? undefined : arena.origins[0];
    if (managed !== null && (environment?.length !== managed.captures.length || empty?.kind !== "complete"
      || empty.producers.length !== 0 || empty.includesAbsence))
      return bodyFrontier("A managed delegate requires its actual captured environment.");
    const callCaptures: CallCaptureTransport[] = [];
    const count = direct?.length ?? environment?.length ?? 0;
    for (let index = 0; index < count; index += 1) {
      let place: PlaceId;
      if (direct !== null) {
        const captureWork = chargeWork(account, 1);
        if (captureWork !== null) return captureWork;
        const capture = requirePresent(direct[index], { owner: "analyses/body", query: null, origin: terminator.origin,
          message: "A selected body call retains every actual capture transport." });
        place = capture.place;
        if (capture.capture === "captured-value") {
          const growth = chargeResultEntries(account, 2)
            ?? bounded("maximumRelationalReferencesPerBody", 1, contextReferences);
          if (growth !== null) return growth;
          contextReferences += 1;
          callCaptures.push({ kind: "value", place });
          continue;
        }
      } else {
        const paid = chargeWork(account, 3);
        if (paid !== null) return paid;
        const capture = environment?.[index];
        if (managed === null || capture?.index !== index || empty === undefined)
          return bodyFrontier("A managed capture requires its selected index.");
        if ("origins" in capture) {
          const retained = chargeResultEntries(account, 3) ?? bounded("maximumRelationalReferencesPerBody", 1, contextReferences);
          if (retained !== null) return retained;
          const origins = managed.arena.origins[capture.origins];
          if (origins?.kind !== "complete" || origins.includesAbsence)
            return bodyFrontier("A managed value capture requires its actual value origins.");
          if (origins.producers.length === 0) {
            callCaptures.push({ kind: "held", place: null, binding: { index, origins: empty.id } });
          } else {
            const inspect = chargeWork(account, 4);
            if (inspect !== null) return inspect;
            const identity = origins.producers[0];
            const subject = identity === undefined ? undefined : managed.arena.boundProducers[identity];
            const producer = subject === undefined ? undefined : managed.arena.producers[subject.producer];
            if (origins.producers.length !== 1 || subject?.context !== 0 || producer?.kind !== "capture"
              || producer.index !== index || producer.path !== null)
              return bodyFrontier("A managed reference capture retains its own incoming value.");
            const immutable = lexicalCapturePlace(deps, mir, terminator, managed, capture);
            if (immutable.kind !== "complete") return immutable;
            callCaptures.push({ kind: "value", place: immutable.value });
          }
          contextReferences += 1;
          continue;
        }
        const location = lexicalCapturePlace(deps, mir, terminator, managed, capture.cell);
        if (location.kind !== "complete") return location;
        place = location.value;
      }
      const growth = chargeResultEntries(account, 6);
      if (growth !== null) return growth;
      const local = readLocal(mir, { kind: "place", place });
      const incoming = capturedLocals.get(local);
      const sourceWork = chargeWork(account, 2);
      if (sourceWork !== null) return sourceWork;
      const actual = requirePresent(mir.locals[local], { owner: "analyses/body", query: null, origin: terminator.origin,
        message: "A verified capture retains its actual executing local." });
      if (incoming === undefined && actual.role.kind === "user") {
        if (localSlots === null) {
          const live = solveStorageLive(input, entry, account);
          if (live.kind !== "complete") return live;
          localSlots = live.value;
        }
        const lookup = chargeWork(account, 1);
        if (lookup !== null) return lookup;
        if (localSlots[block.id]?.has(local) !== true)
          return bodyFrontier("BodyAnalysis requires the actual must-live-at-call relation for this captured local slot.");
      }
      let binding = incoming ?? callerCaptures.get(local);
      if (binding === undefined) {
        const growth = chargeWork(account, 2) ?? chargeResultEntries(account, 11);
        if (growth !== null) return growth;
        const callerLocal = actual;
        if (callerLocal.role.kind !== "parameter" && callerLocal.role.kind !== "receiver" && callerLocal.role.kind !== "user")
          return bodyFrontier("BodyAnalysis requires the actual local lifetime and value-subject binding for this captured slot.");
        const declaration = callerLocal.source === null ? undefined : tir.locals[callerLocal.source.local];
        if (callerLocal.source === null || callerLocal.source.body !== tir.body || declaration?.id !== callerLocal.source.local)
          return bodyFrontier("A captured caller slot retains its actual qualified source local, not its formal value identity.");
        let at: SourceNodeRef | null = null;
        if (callerLocal.role.kind === "user") {
          const projection = chargeWork(account, 3) ?? chargeResultEntries(account, 2);
          if (projection !== null) return projection;
          const reference = declaration.declaration;
          const node = source.get(reference.value.node);
          const annotation = node?.tsonic;
          const target = annotation !== undefined && annotation !== null && "declaration" in annotation ? annotation.declaration : null;
          if (node === undefined || reference.kind === "body" && reference.value.body !== tir.body
            || typeof target !== "object" || target === null || !("kind" in target) || target.kind !== "local"
            || target.local.body !== tir.body || !Object.is(target.local.local, declaration.id))
            return bodyFrontier("A captured local declaration retains its actual executing occurrence and qualified local association.");
          at = { kind: "body", value: { body: tir.body, node: node.id } };
        }
        const subject = callerLocalSubjects?.get(callerLocal.source.local);
        const subjectRows = subject === undefined ? 2 : 0;
        const subjectReferences = subject === undefined ? 5 : 3;
        const bound = bounded("maximumRelationalRecordsPerBody", arena.cells.length + arena.boundProducers.length
          + arena.producers.length + arena.contexts.length + arena.origins.length + 2 + subjectRows)
          ?? bounded("maximumRelationalReferencesPerBody", subjectReferences, contextReferences);
        if (bound !== null) return bound;
        const cell = cells.length;
        const location = subject ?? boundProducerId(boundProducers.length);
        const producer = producerId(producers.length);
        cells.push({ id: cell, role: { kind: "local", local }, occurrence: at !== null
          ? { kind: "declared", at: { kind: "node", node: at } }
          : { kind: "entry", execution, local } });
        cellLocals.push(local);
        if (subject === undefined) {
          if (callerLocalSubjects === null) {
            const retained = chargeResultEntries(account, 1);
            if (retained !== null) return retained;
            callerLocalSubjects = new Map();
          }
          producers.push({ id: producer, path: null, kind: "local", local: callerLocal.source });
          boundProducers.push({ id: location, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
          callerLocalSubjects.set(callerLocal.source.local, location);
        }
        binding = { index, location, cell };
        callerCaptures.set(local, binding);
        contextReferences += subjectReferences;
      }
      const references = bounded("maximumRelationalReferencesPerBody", 2, contextReferences);
      if (references !== null) return references;
      contextReferences += 2;
      callCaptures.push({ kind: "location", place, binding: { index, location: binding.location, cell: binding.cell } });
    }
    calls.set(block.id, callCaptures);
  }
  return { kind: "complete", value: { calls, references: contextReferences } };
}
