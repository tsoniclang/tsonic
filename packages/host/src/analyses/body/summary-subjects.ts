import type { DataflowResult } from "../../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import { requirePresent } from "../../diag/index.js";
import type { BlockId, BoundProducerId, ProducerId, ValueContextId } from "../../ids/contract.js";
import { boundProducerId, producerId, valueContextId } from "../../ids/index.js";
import type { BoundProducer, CallbackExchange, CaptureBinding, LogicalCellRow, OpenBoundary, Origins, Producer, RelationalArena, SummaryRetention, ValueContext } from "../../ir-facts/contract.js";
import type { BodyRoundDeps } from "./contract.js";
import { bodyFrontier } from "./places.js";
import type { ReceivedHandles } from "./created-results.js";

type Subjects = Pick<RelationalArena, "producers" | "boundProducers" | "origins" | "boundaries">;
type SelectedCallback = Extract<CallbackExchange, { readonly kind: "known" }>;

export function projectSummaryContexts(deps: BodyRoundDeps, source: readonly ValueContext[], handles: number, callbacks: readonly SelectedCallback[],
  received: ReadonlyMap<BlockId, ReceivedHandles> | null, bindings: BoundProducer[], removedLocals: number, boundaries: readonly OpenBoundary[],
  cells: readonly LogicalCellRow[]):
  DataflowResult<{ readonly contexts: readonly ValueContext[]; readonly callbacks: readonly SelectedCallback[]; readonly boundaries: readonly OpenBoundary[] }> {
  const { account } = deps;
  const start = chargeWork(account, 1) ?? chargeResultEntries(account, 5);
  if (start !== null) return start;
  const entry = source[0];
  if (entry === undefined || entry.id !== 0) return bodyFrontier("A callback summary retains its actual incoming value context.");
  const contexts: ValueContext[] = [entry];
  for (let ordinal = 1; ordinal <= handles; ordinal += 1) {
    const paid = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (paid !== null) return paid;
    const context = source[ordinal];
    if (context?.id !== ordinal) return bodyFrontier("A returned handle retains its actual evaluated creation context.");
    contexts.push(context);
  }
  const selected: SelectedCallback[] = [];
  const image = new Map<ValueContextId, ValueContextId>();
  if (received !== null) for (const factory of received.values()) {
    for (const handle of factory.subjects.values()) {
      const paid = chargeWork(account, 4) ?? chargeResultEntries(account, 1);
      if (paid !== null) return paid;
      const original = source[handle.context];
      const position = handle.producer - removedLocals;
      const row = bindings[position];
      if (original?.id !== handle.context || row?.id !== position || row.context !== handle.context)
        return bodyFrontier("A summary retains the bound result and the applied formation context of that particular call.");
      const id = valueContextId(contexts.length);
      if (id === original.id) contexts.push(original);
      else {
        const replace = chargeResultEntries(account, 2);
        if (replace !== null) return replace;
        bindings[position] = { ...row, context: id };
        contexts.push({ ...original, id });
      }
    }
  }
  for (let position = 0; position < callbacks.length; position += 1) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const callback = callbacks[position];
    if (callback === undefined) return bodyFrontier("A completed callback exchange retains its actual dense position.");
    let id = image.get(callback.context);
    if (id === undefined) {
      const pull = chargeWork(account, 1);
      if (pull !== null) return pull;
      const value = source[callback.context];
      if (value === undefined || value.id !== callback.context || value.id === 0
        || value.receiver !== null || value.captures.length !== 0)
        return bodyFrontier("An open callable exchange retains its actual argument context, without a synthetic receiver or capture environment.");
      const growth = chargeResultEntries(account, 3);
      if (growth !== null) return growth;
      id = valueContextId(contexts.length);
      contexts.push(id === value.id ? value : { ...value, id });
      image.set(value.id, id);
    }
    const reserve = chargeResultEntries(account, id === callback.context ? 1 : 2);
    if (reserve !== null) return reserve;
    selected.push(id === callback.context ? callback : { ...callback, context: id });
  }
  let mapped: OpenBoundary[] | null = null;
  for (let position = 0; position < boundaries.length; position += 1) {
    const read = chargeWork(account, 3);
    if (read !== null) return read;
    const boundary = boundaries[position];
    if (boundary?.id !== position) return bodyFrontier("Summary boundaries retain the actual dense arena order.");
    const original = boundary.context;
    let id = original <= handles ? original : image.get(original);
    if (id === undefined) {
      const value = source[original];
      if (value?.id !== original) return bodyFrontier("An opaque boundary retains its actual settled call context.");
      let visible: CaptureBinding[] | null = null;
      if (removedLocals !== 0) for (let index = 0; index < value.captures.length; index += 1) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const capture = requirePresent(value.captures[index], { owner: "analyses/body", query: null, origin: null,
          message: "A projected boundary retains the ordered capture slots from its executing context." });
        if ("cell" in capture && cells[capture.cell]?.role.kind === "local") {
          if (visible === null) {
            const prefix = chargeWork(account, index) ?? chargeResultEntries(account, index + 1);
            if (prefix !== null) return prefix;
            visible = value.captures.slice(0, index);
          }
        } else if (visible !== null) {
          const keep = chargeResultEntries(account, 1);
          if (keep !== null) return keep;
          visible.push(capture);
        }
      }
      id = valueContextId(contexts.length);
      const keep = chargeResultEntries(account, id === original && visible === null ? 2 : 3);
      if (keep !== null) return keep;
      contexts.push(id === original && visible === null ? value : { ...value, id, captures: visible ?? value.captures });
      image.set(original, id);
    }
    if (id !== original) {
      const room = chargeResultEntries(account, 1 + (mapped === null ? 1 + boundaries.length : 0))
        ?? (mapped === null ? chargeWork(account, boundaries.length) : null);
      if (room !== null) return room;
      mapped ??= [...boundaries];
      mapped[position] = { ...boundary, context: id };
    }
  }
  return { kind: "complete", value: { contexts, callbacks: selected, boundaries: mapped ?? boundaries } };
}

interface LocalInterval {
  readonly firstProducer: number;
  readonly firstBound: number;
  readonly length: number;
}

export function projectSummarySubjects(deps: BodyRoundDeps, arena: Subjects, local: LocalInterval,
  retention: readonly SummaryRetention[]): DataflowResult<Subjects & { readonly boundProducers: BoundProducer[]; readonly retention: readonly SummaryRetention[] }> {
  const { account } = deps;
  const { firstProducer, firstBound, length } = local;
  const pastProducer = firstProducer + length;
  const pastBound = firstBound + length;
  const producer = (id: ProducerId): ProducerId => id < firstProducer ? id : id >= pastProducer
    ? producerId(id - length) : bodyFrontier("A summary producer cannot name its executing caller's local storage subject.");
  const bound = (id: BoundProducerId): BoundProducerId => id < firstBound ? id : id >= pastBound
    ? boundProducerId(id - length) : bodyFrontier("A summary value cannot name its executing caller's local storage subject.");
  const setup = chargeResultEntries(account, 6);
  if (setup !== null) return setup;
  const producers: Producer[] = [];
  const boundProducers: BoundProducer[] = [];
  const origins: Origins[] = [];
  const boundaries: OpenBoundary[] = [];
  const retained: SummaryRetention[] = [];
  for (let index = 0; index < arena.producers.length; index += 1) {
    if (index === firstProducer) index = pastProducer;
    if (index >= arena.producers.length) break;
    const paid = chargeWork(account, 1) ?? chargeResultEntries(account, index < firstProducer ? 1 : 2);
    if (paid !== null) return paid;
    const row = requirePresent(arena.producers[index], { owner: "analyses/body", query: null, origin: null,
      message: "Summary projection retains the actual producer row." });
    producers.push(index < firstProducer ? row : { ...row, id: producer(row.id) });
  }
  for (let index = 0; index < arena.boundProducers.length; index += 1) {
    if (index === firstBound) index = pastBound;
    if (index >= arena.boundProducers.length) break;
    const paid = chargeWork(account, 1) ?? chargeResultEntries(account, index < firstBound ? 1 : 2);
    if (paid !== null) return paid;
    const row = requirePresent(arena.boundProducers[index], { owner: "analyses/body", query: null, origin: null,
      message: "Summary projection retains the actual bound producer row." });
    boundProducers.push(index < firstBound ? row : { ...row, id: bound(row.id), producer: producer(row.producer) });
  }
  for (let index = 0; index < arena.origins.length; index += 1) {
    const paid = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (paid !== null) return paid;
    const row = requirePresent(arena.origins[index], { owner: "analyses/body", query: null, origin: null,
      message: "Summary projection retains the actual Origins row." });
    const last = row.producers.at(-1);
    if (last === undefined || last < firstBound) origins.push(row);
    else {
      const next = chargeWork(account, row.producers.length) ?? chargeResultEntries(account, 2 + row.producers.length);
      if (next !== null) return next;
      origins.push({ ...row, producers: row.producers.map(bound) });
    }
  }
  for (let index = 0; index < arena.boundaries.length; index += 1) {
    const paid = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (paid !== null) return paid;
    const row = requirePresent(arena.boundaries[index], { owner: "analyses/body", query: null, origin: null,
      message: "Summary projection retains the actual boundary row." });
    const subject = producer(row.subject);
    const copy = subject === row.subject ? null : chargeResultEntries(account, 1);
    if (copy !== null) return copy;
    boundaries.push(subject === row.subject ? row : { ...row, subject });
  }
  for (let index = 0; index < retention.length; index += 1) {
    const paid = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (paid !== null) return paid;
    const row = requirePresent(retention[index], { owner: "analyses/body", query: null, origin: null,
      message: "Summary projection retains the actual value retention row." });
    const source = bound(row.source);
    const copy = source === row.source ? null : chargeResultEntries(account, 1);
    if (copy !== null) return copy;
    retained.push(source === row.source ? row : { ...row, source });
  }
  return { kind: "complete", value: { producers, boundProducers, origins, boundaries, retention: retained } };
}
