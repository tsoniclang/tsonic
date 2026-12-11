import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BoundProducerId, OriginsId, PlaceId, TyId } from "../../ids/contract.js";
import type { Producer, RelationalArena, Summary } from "../../ir-facts/contract.js";
import type { MirTerminator } from "../../ir-mir/contract.js";
import type { BodyRoundDeps, BodyRoundInput } from "./contract.js";
import { bodyFrontier } from "./places.js";
import type { LocalReferenceProducers } from "./projection-effects.js";
import type { StorageReach } from "./storage.js";
import { isOriginFreeProduct, valueKind } from "./values.js";
import type { FormedHandle } from "./initialization.js";
import { heldHandleOf } from "./initialization.js";
import type { ReceivedHandle, ReceivedHandles } from "./created-results.js";
export function nativeAwaitStorages(input: BodyRoundInput, account: DataflowAccount):
  DataflowResult<ReadonlySet<TyId> | null> {
  let storages: Set<TyId> | null = null;
  const retain = (storage: TyId): DataflowStop | null => {
    if (storages?.has(storage) === true) return null;
    const keep = chargeResultEntries(account, storages === null ? 2 : 1);
    if (keep !== null) return keep;
    (storages ??= new Set()).add(storage);
    return null;
  };
  for (let position = 0; position < input.suspensionEdges.length; position++) {
    const row = chargeWork(account, 1);
    if (row !== null) return row;
    const edge = input.suspensionEdges[position];
    if (edge === undefined) return bodyFrontier("Selected handle storage requires the admitted suspension edge.");
    if (edge.role !== "resume") continue;
    const block = chargeWork(account, 3);
    if (block !== null) return block;
    const term = input.mir.blocks[edge.block]?.terminator;
    if (term?.kind !== "await" || term.route !== "native-promise") continue;
    const read = chargeWork(account, 4);
    if (read !== null) return read;
    const operand = term.operand;
    const storage = operand.kind === "place" ? input.mir.places[operand.place]?.storage : input.mir.constants[operand.constant]?.type;
    if (storage === undefined) return bodyFrontier("A native await retains its selected operand's actual storage.");
    const keep = retain(storage);
    if (keep !== null) return keep;
  }
  return { kind: "complete", value: storages };
}

export function enterHeldComputations(deps: BodyRoundDeps, arena: RelationalArena, handles: ReadonlyMap<BlockId, FormedHandle> | null, received: ReadonlyMap<BlockId, ReceivedHandles> | null,
  operand: OriginsId, dormant: ReadonlySet<BoundProducerId> | undefined,
  enter: (handle: FormedHandle, summary: Summary) => DataflowStop | null, enterReceived: (handle: ReceivedHandle) => DataflowStop | null): DataflowStop | null {
  const { account } = deps;
  const header = chargeWork(account, 3);
  if (header !== null) return header;
  const holding = arena.origins[operand];
  if (holding?.id !== operand) return bodyFrontier("A drive retains the actual solved operand value.");
  const alternatives = holding.producers;
  for (let index = 0; index < alternatives.length; index++) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const producer = alternatives[index];
    if (dormant !== undefined && producer !== undefined && !dormant.has(producer)) continue;
    const selected = heldHandleOf(deps, arena, handles, received, producer);
    if (selected.kind !== "complete") return selected;
    const formed = selected.value;
    if (formed === null || !("factory" in formed) && (formed.activation === "at-creation" || formed.summary === null)) continue;
    const paid = chargeWork(account, 2);
    if (paid !== null) return paid;
    if ("factory" in formed) {
      const effects = formed.effects;
      if (effects?.computation == null) return bodyFrontier("A driven received handle retains its original selected computation.");
      const needs = enterReceived(formed);
      if (needs !== null) return needs;
    } else {
      const callee = formed.call.callee;
      if (formed.summary === null || callee.kind !== "direct" || callee.resolution.activation === null)
        return bodyFrontier("A driven local handle retains the selected lazy computation of its original invocation.");
      const needs = enter(formed, formed.summary);
      if (needs !== null) return needs;
    }
  }
  return null;
}

type Event = Extract<MirTerminator, { readonly kind: "await" | "yield" | "delegate" }>;
type JoinedCall = Extract<MirTerminator, { readonly kind: "call" }>;
type Channel = Extract<Producer, { readonly kind: "suspension-input" }>["channel"];
export interface ReachedSuspension {
  readonly term: Event | JoinedCall;
  readonly first: number;
  end: number;
  readonly resume: OriginsId | null;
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
    if (term?.kind === "call" && term.callee.kind === "body" && term.callee.completion === "join") {
      const retain = chargeWork(account, 1) ?? chargeResultEntries(account, sites === null ? 3 : 2);
      if (retain !== null) return retain;
      (sites ??= new Map()).set(block, { term, first: index, end: index + 1, resume: null, returned: null, thrown: null });
      continue;
    }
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
    const destination = term.destination;
    const resume = destination === null ? null : incoming(destination, term.kind === "await" ? "awaited" : "sent");
    if (resume !== null && typeof resume !== "number") return resume;
    let returned: OriginsId | null = null;
    if (term.kind !== "await") {
      const returnRead = chargeWork(account, 1);
      if (returnRead !== null) return returnRead;
      const destination = term.return.destination;
      if (destination !== null) {
        const value = incoming(destination, "return");
        if (typeof value !== "number") return value;
        returned = value;
      }
    }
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

export function retainSuspensionSurvivors(deps: BodyRoundDeps, input: BodyRoundInput, site: ReachedSuspension, origins: readonly OriginsId[],
  retain: (origins: OriginsId) => DataflowStop | null): DataflowStop | null {
  const account = deps.account;
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const edges = [];
  for (let index = site.first; index < site.end; index++) {
    const paid = chargeWork(account, 2) ?? chargeResultEntries(account, 1);
    if (paid !== null) return paid;
    const edge = input.suspensionEdges[index];
    if (edge === undefined) return bodyFrontier("The reached suspension requires its exact successor states.");
    const base = edge.destination === null ? null : input.mir.places[edge.destination]?.base;
    if (base === undefined) return bodyFrontier("An incoming suspension write names actual MIR storage.");
    edges.push({ words: edge.liveWords, kill: base?.kind === "local" ? base.local : null });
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
      const paid = chargeWork(account, 3);
      if (paid !== null) return paid;
      const bit = 31 - Math.clz32(live & -live);
      live &= live - 1;
      const slot = word * 32 + bit;
      const entering = origins[slot];
      if (entering === undefined) return bodyFrontier("A surviving local retains its actual incoming value.");
      const retained = retain(entering);
      if (retained !== null) return retained;
    }
  }
  return null;
}
