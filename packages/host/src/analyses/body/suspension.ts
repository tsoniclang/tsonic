import type { DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BoundProducerId, NodeId, OriginsId, PlaceId, ProducerId } from "../../ids/contract.js";
import { valueContextId } from "../../ids/index.js";
import type { BoundActivation, HandleDriveWitness, MirPoint, Producer, RelationalArena, Summary, SurvivingLocalWitness, SuspensionValue } from "../../ir-facts/contract.js";
import { admitArtifactIdentity, compareBoundActivations } from "../../ir-facts/index.js";
import { instanceKey } from "../../ir-types/index.js";
import type { MirTerminator } from "../../ir-mir/contract.js";
import type { BodyRoundDeps, BodyRoundInput } from "./contract.js";
import { bodyFrontier } from "./places.js";
import type { LocalReferenceProducers } from "./projection-effects.js";
import type { StorageReach } from "./storage.js";
import { isOriginFreeProduct, valueKind } from "./values.js";
import type { FormedHandle } from "./initialization.js";
import { heldHandleOf } from "./initialization.js";
import type { ReceivedHandle, ReceivedHandles } from "./created-results.js";
import { orderedRows } from "./source.js";

export function recordHandleDrives(deps: BodyRoundDeps, arena: RelationalArena, handles: ReadonlyMap<BlockId, FormedHandle> | null, received: ReadonlyMap<BlockId, ReceivedHandles> | null,
  operand: OriginsId, dormant: ReadonlySet<BoundProducerId> | undefined, node: NodeId, point: MirPoint, activations: BoundActivation[],
  enter: (handle: FormedHandle, summary: Summary) => DataflowStop | null, enterReceived: (handle: ReceivedHandle) => DataflowStop | null): DataflowResult<readonly HandleDriveWitness[]> {
  const { account } = deps;
  const header = chargeWork(account, 3) ?? chargeResultEntries(account, 1);
  if (header !== null) return header;
  const holding = arena.origins[operand];
  if (holding?.id !== operand) return bodyFrontier("A drive retains the actual solved operand value.");
  const alternatives = holding.producers;
  const drives: HandleDriveWitness[] = [];
  let pending: { readonly row: BoundActivation; readonly key: string }[] | null = null;
  for (let index = 0; index < alternatives.length; index++) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const producer = alternatives[index];
    if (dormant !== undefined && producer !== undefined && !dormant.has(producer)) continue;
    const selected = heldHandleOf(deps, arena, handles, received, producer);
    if (selected.kind !== "complete") return selected;
    const formed = selected.value;
    if (formed === null || !("factory" in formed) && formed.summary === null) continue;
    const paid = chargeWork(account, 7) ?? chargeResultEntries(account, 4);
    if (paid !== null) return paid;
    let activation;
    if ("factory" in formed) {
      const effects = formed.effects;
      if (effects?.computation == null) return bodyFrontier("A driven received handle retains its original selected computation.");
      const needs = enterReceived(formed);
      if (needs !== null) return needs;
      activation = effects.computation.instance;
    } else {
      const callee = formed.call.callee;
      if (formed.summary === null || callee.kind !== "direct" || callee.resolution.decision.activation !== "when-first-driven" || callee.resolution.activation === null)
        return bodyFrontier("A driven local handle retains the selected lazy computation of its original invocation.");
      const needs = enter(formed, formed.summary);
      if (needs !== null) return needs;
      activation = callee.resolution.activation;
    }
    const context = formed.context;
    drives.push({ producer: "factory" in formed ? formed.producer : formed.bound, context, block: formed.block, node: formed.call.tir.node });
    const row = { node, point, activation, context, caller: valueContextId(0), entry: null };
    if (alternatives.length === 1) activations.push(row);
    else {
      const key = chargeWork(account, activation.body.length) ?? admitArtifactIdentity(activation.bindings, account)
        ?? chargeResultEntries(account, pending === null ? 3 : 2);
      if (key !== null) return key;
      (pending ??= []).push({ row, key: instanceKey(activation) });
    }
  }
  if (pending !== null) {
    const ordered = orderedRows(pending, (left, right) => chargeWork(account, left.key.length + right.key.length) === null
      ? compareBoundActivations(left.row, left.key, "", right.row, right.key, "") : 0, account);
    if (ordered.kind !== "complete") return ordered;
    for (let index = 0; index < ordered.value.length; index++) {
      const step = chargeWork(account, 1);
      if (step !== null) return step;
      const selected = ordered.value[index];
      if (selected === undefined) return bodyFrontier("Every ordered drive retains its selected activation.");
      activations.push(selected.row);
    }
  }
  return { kind: "complete", value: drives };
}

type Event = Extract<MirTerminator, { readonly kind: "await" | "yield" | "delegate" }>;
type Channel = Extract<Producer, { readonly kind: "suspension-input" }>["channel"];
export interface ReachedSuspension {
  readonly term: Event;
  readonly first: number;
  end: number;
  readonly resume: OriginsId;
  readonly returned: OriginsId | null;
  readonly thrown: OriginsId | null;
}

export function prepareSuspensions(deps: BodyRoundDeps, input: BodyRoundInput, entries: readonly StorageReach[], empty: OriginsId, absent: OriginsId,
  producers: LocalReferenceProducers | null,
  issue: (term: Event, block: BlockId, channel: Channel, includesAbsence: boolean) => OriginsId | DataflowStop
): DataflowResult<ReadonlyMap<BlockId, ReachedSuspension> | null> {
  const account = deps.account;
  let sites: Map<BlockId, ReachedSuspension> | null = null;
  for (let index = 0; index < input.suspensionEdges.length; index++) {
    const paid = chargeWork(account, 1);
    if (paid !== null) return paid;
    const edge = input.suspensionEdges[index];
    if (edge === undefined) return bodyFrontier("Suspension requires a dense edge inventory from StorageUse.");
    const block = edge.block;
    if (entries[block] == null) continue;
    const prior = sites?.get(block);
    if (prior !== undefined) {
      if (prior.end !== index) return bodyFrontier("Edges of the same suspension must retain their replay order.");
      prior.end++;
      continue;
    }
    const read = chargeWork(account, 3);
    if (read !== null) return read;
    const term = input.mir.blocks[block]?.terminator;
    if (term?.kind !== "await" && term?.kind !== "yield" && term?.kind !== "delegate")
      return bodyFrontier("A reached suspension must retain its original MIR terminator.");
    const incoming = (place: PlaceId, channel: Channel): OriginsId | DataflowStop => {
      const destination = input.mir.places[place];
      if (destination === undefined) return bodyFrontier("A suspension input requires its actual destination.");
      const kind = valueKind(deps, destination.storage);
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
      if (kind === "primitive" || kind === "primitive-sum" || isOriginFreeProduct(kind)) return empty;
      if (kind === "absence" || kind === "primitive-optional") return absent;
      if (kind === "reference" || kind === "array-reference" || kind === "callable" || kind === "reference-optional")
        return issue(term, block, channel, kind === "reference-optional");
      if (kind === null && producers !== null && (channel === "sent" || channel === "return")) {
        const read = chargeWork(account, 5);
        if (read !== null) return read;
        const base = destination.base;
        const receipt = base.kind === "local" ? producers.get(base.local) : null;
        if (receipt?.kind === "yield-input" && receipt.site === term && receipt.place === place && receipt.channel === channel
          && receipt.selected === destination.storage)
          return issue(term, block, channel, true);
      }
      return bodyFrontier("A suspension input requires its selected carrier and reference-holding law.");
    };
    const resumeRead = chargeWork(account, 1);
    if (resumeRead !== null) return resumeRead;
    const resume = incoming(term.destination, term.kind === "await" ? "awaited" : "sent");
    if (typeof resume !== "number") return resume;
    const returned = term.kind === "await" ? null : chargeWork(account, 1) ?? incoming(term.return.destination, "return");
    if (returned !== null && typeof returned !== "number") return returned;
    const failure = chargeWork(account, 1);
    if (failure !== null) return failure;
    const unwind = term.unwind.kind;
    const thrown = unwind === "none" || unwind === "abort" ? null : issue(term, block, "thrown", true);
    if (thrown !== null && typeof thrown !== "number") return thrown;
    const retain = chargeWork(account, 1) ?? chargeResultEntries(account, sites === null ? 3 : 2);
    if (retain !== null) return retain;
    (sites ??= new Map()).set(block, { term, first: index, end: index + 1, resume, returned, thrown });
  }
  return { kind: "complete", value: sites };
}

export function suspensionSurvivors(deps: BodyRoundDeps, input: BodyRoundInput, site: ReachedSuspension, origins: readonly OriginsId[],
  witnesses: SurvivingLocalWitness[], retain: (origins: OriginsId, sources: ProducerId[]) => DataflowResult<SuspensionValue["retention"]>): DataflowResult<readonly SuspensionValue[]> {
  const account = deps.account;
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
  if (setup !== null) return setup;
  const rows: SuspensionValue[] = [];
  const edges = [];
  for (let index = site.first; index < site.end; index++) {
    const paid = chargeWork(account, 2) ?? chargeResultEntries(account, 1);
    if (paid !== null) return paid;
    const edge = input.suspensionEdges[index];
    if (edge === undefined) return bodyFrontier("The reached suspension requires its exact successor states.");
    const base = edge.destination === null ? null : input.mir.places[edge.destination]?.base;
    if (base === undefined) return bodyFrontier("An incoming suspension write names actual MIR storage.");
    edges.push({ role: edge.role, words: edge.liveWords, kill: base?.kind === "local" ? base.local : null });
  }
  for (let word = 0; word < Math.ceil(input.mir.locals.length / 32); word++) {
    let live = 0;
    for (const edge of edges) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const bits = edge.words[word];
      if (bits === undefined) return bodyFrontier("A suspension edge requires its complete solved live-local state.");
      live |= edge.kill !== null && edge.kill >>> 5 === word ? bits & ~(1 << (edge.kill & 31)) : bits;
    }
    while (live !== 0) {
      const paid = chargeWork(account, 4) ?? chargeResultEntries(account, 4);
      if (paid !== null) return paid;
      const bit = 31 - Math.clz32(live & -live);
      live &= live - 1;
      const slot = word * 32 + bit;
      const local = input.mir.locals[slot];
      const entering = origins[slot];
      if (local === undefined || entering === undefined) return bodyFrontier("A surviving local retains its actual incoming value.");
      const continuations: ("resume" | "return" | "unwind")[] = [];
      let onResume = false, onReturn = false, onUnwind = false;
      for (const edge of edges) {
        const check = chargeWork(account, 1);
        if (check !== null) return check;
        const bits = edge.words[word];
        if (edge.kill === local.id || bits === undefined || (bits & (1 << bit)) === 0) continue;
        const add = chargeResultEntries(account, 1);
        if (add !== null) return add;
        continuations.push(edge.role);
        if (edge.role === "resume") onResume = true;
        else if (edge.role === "return") onReturn = true;
        else onUnwind = true;
      }
      const sources: ProducerId[] = [];
      const retained = retain(entering, sources);
      if (retained.kind !== "complete") return retained;
      rows.push({ local: local.id, origins: entering, continuations, retention: retained.value });
      witnesses.push({ local: local.id, origins: entering, onResume, onReturn, onUnwind, retained: sources });
    }
  }
  return { kind: "complete", value: rows };
}
