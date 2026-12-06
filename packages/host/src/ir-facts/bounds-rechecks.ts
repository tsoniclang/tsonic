import type { DataflowAccount, DataflowResult, GraphOrdering, MirDirectedGraph } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork, graphOfMir, orderGraph, orderRows, predecessors } from "../dataflow/index.js";
import type { BlockId, LocalId, NodeId, PlaceId } from "../ids/contract.js";
import type { MirBlock, MirBody, MirTerminator } from "../ir-mir/contract.js";
import type { BoundsRecheckFact, BoundsRechecksOf, RefinementSources } from "./contract.js";
import { contentsStore, extentEffect } from "./counted-guard.js";
import { writesOnEdge } from "./field-refinements.js";

type Check = Extract<MirTerminator, { readonly kind: "check" }>;
interface Site {
  readonly block: BlockId;
  readonly check: Check;
  readonly receiver: PlaceId;
  readonly indexNode: NodeId;
  readonly baseLocal: LocalId | null;
  readonly indexLocal: LocalId | null;
  readonly heldIndex: boolean;
}

interface Flow {
  readonly graph: MirDirectedGraph;
  readonly order: GraphOrdering;
  readonly incoming: readonly (readonly number[])[];
  readonly entry: number;
}

const none: { readonly kind: "complete"; readonly value: null } = { kind: "complete", value: null };
const empty: { readonly kind: "complete"; readonly value: readonly BoundsRecheckFact[] } = { kind: "complete", value: [] };
const killed: { readonly kind: "complete"; readonly value: true } = { kind: "complete", value: true };
const unchanged: { readonly kind: "complete"; readonly value: false } = { kind: "complete", value: false };

function physical(mir: MirBody, flow: Flow, position: number): MirBlock | undefined {
  const blocks = flow.graph.qualification?.blocks;
  const id = blocks === undefined ? position : blocks[position];
  return id === undefined ? undefined : mir.blocks[id];
}

function overwritten(mir: MirBody, site: Site, place: PlaceId, account: DataflowAccount): DataflowResult<boolean> {
  const paid = chargeWork(account, 2);
  if (paid !== null) return paid;
  const base = mir.places[place]?.base;
  if (base?.kind === "local") return base.local === site.baseLocal || base.local === site.indexLocal ? killed : unchanged;
  if (base?.kind === "static") return unchanged;
  const contents = contentsStore(mir, place, base, account);
  return contents.kind !== "complete" ? contents : contents.value ? unchanged : killed;
}

function proof(mir: MirBody, flow: Flow, site: Site, positions: readonly number[], inputs: RefinementSources,
  account: DataflowAccount): DataflowResult<BoundsRecheckFact | null> {
  const reserve = chargeWork(account, positions.length) ?? chargeResultEntries(account, 2 + positions.length * 2);
  if (reserve !== null) return reserve;
  const pending = [...positions];
  const between = new Set(positions);
  let guard: BlockId | null = null;
  while (pending.length !== 0) {
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const point = pending.pop();
    if (point === undefined || point === flow.entry) return none;
    const block = physical(mir, flow, point);
    const incoming = flow.incoming[point];
    if (block === undefined || incoming === undefined) return none;
    for (let index = 0; index < incoming.length; index += 1) {
      const step = chargeWork(account, 3);
      if (step !== null) return step;
      const predecessor = incoming[index];
      if (predecessor === undefined || !flow.order.reachable[predecessor]) continue;
      const previous = physical(mir, flow, predecessor);
      if (previous === undefined || previous.id === site.block) return none;
      const term = previous.terminator;
      if (term.kind === "check" && term.place === site.check.place && term.tir.body === mir.body && term.tir.node === site.check.tir.node) {
        if (term.next !== block.id || (term.unwind.kind === "handler" || term.unwind.kind === "carry") && term.unwind.target === block.id
          || guard !== null && guard !== previous.id) return none;
        guard = previous.id;
      } else if (!between.has(predecessor)) {
        const hold = chargeResultEntries(account, 2);
        if (hold !== null) return hold;
        between.add(predecessor);
        pending.push(predecessor);
      }
    }
  }
  if (guard === null) return none;
  let stable = site.baseLocal !== null && site.heldIndex;
  for (const position of between) {
    if (!stable) break;
    const enter = chargeWork(account, 2);
    if (enter !== null) return enter;
    const block = physical(mir, flow, position);
    if (block === undefined) return none;
    for (let index = 0; stable && index < block.statements.length; index += 1) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      const row = block.statements[index];
      if (row === undefined) return none;
      if (row.kind === "assign") {
        const write = overwritten(mir, site, row.place, account);
        if (write.kind !== "complete") return write;
        stable = !write.value;
      } else if (row.kind === "storage-live" || row.kind === "storage-dead") stable = row.local !== site.baseLocal && row.local !== site.indexLocal;
    }
    if (!stable || block.id === site.block) continue;
    const terminator = block.terminator;
    const preserves = extentEffect(block.id, terminator, inputs.summaryAt, account);
    if (preserves.kind !== "complete") return preserves;
    stable = preserves.value;
    const successors = flow.graph.successors[position];
    if (successors === undefined) return none;
    for (let index = 0; stable && index < successors.length; index += 1) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      const successor = successors[index];
      if (successor === undefined || !between.has(successor)) continue;
      const target = physical(mir, flow, successor);
      if (target === undefined) return none;
      const write = writesOnEdge(terminator, target.id, place => overwritten(mir, site, place, account), account);
      if (typeof write !== "boolean") return write;
      stable = !write;
    }
  }
  const retain = chargeResultEntries(account, 1);
  return retain ?? { kind: "complete", value: { kind: "bounds-recheck", node: site.check.tir.node, guard, check: site.block,
    place: site.check.place, receiver: site.receiver, index: site.indexNode, status: stable ? "preserved" : "may-change" } };
}

export const boundsRechecks: BoundsRechecksOf = (account, mir, provided, inputs) => {
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 3);
  if (setup !== null) return setup;
  const counts = new Map<PlaceId, number>();
  const sites = new Map<BlockId, Site>();
  let repeated = false;
  for (let index = 0; index < mir.blocks.length; index += 1) {
    const paid = chargeWork(account, 1);
    if (paid !== null) return paid;
    const block = mir.blocks[index];
    if (block === undefined) return empty;
    const check = block.terminator;
    if (check.kind !== "check") continue;
    const read = chargeWork(account, 5);
    if (read !== null) return read;
    if (check.tir.body !== mir.body) continue;
    const source = inputs.sourceOf(check.tir.node);
    if (source?.kind !== "ElementAccessExpression" || source.id !== check.tir.node || source.tsonic.role !== "assignment-target" || !("index" in source.tsonic)
      || source.tsonic.access.kind !== "read-write" || source.tsonic.index.carrier !== "array") continue;
    const base = mir.places[check.place]?.base;
    if (base?.kind !== "checked" || base.projection.kind !== "index" || base.tir.body !== mir.body || base.tir.node !== source.id) continue;
    const holder = mir.places[base.place]?.base;
    const key = base.projection.operand;
    const indexSource = key.kind === "place" ? mir.places[key.place]?.base : null;
    const count = counts.get(check.place) ?? 0;
    const retained = chargeResultEntries(account, count === 0 ? 3 : 2);
    if (retained !== null) return retained;
    counts.set(check.place, count + 1);
    sites.set(block.id, { block: block.id, check, receiver: base.place, indexNode: source.argumentExpression.id,
      baseLocal: holder?.kind === "local" ? holder.local : null, indexLocal: indexSource?.kind === "local" ? indexSource.local : null,
      heldIndex: key.kind === "constant" || indexSource?.kind === "local" });
    repeated ||= count > 0;
  }
  if (!repeated) return empty;
  const graph = graphOfMir(mir, account);
  if (graph.kind !== "complete") return graph;
  let entry: number | undefined;
  for (let index = 0; index < mir.entries.length; index += 1) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const candidate = mir.entries[index];
    if (candidate?.provided === provided) {
      entry = graph.value.qualification === undefined ? candidate.block : graph.value.qualification.entries[index];
      break;
    }
  }
  if (entry === undefined) return empty;
  const retain = chargeResultEntries(account, 4);
  if (retain !== null) return retain;
  const order = orderGraph(graph.value, [entry], account);
  if (order.kind !== "complete") return order;
  const incoming = predecessors(graph.value, account);
  if (incoming.kind !== "complete") return incoming;
  const flow = { graph: graph.value, entry, incoming: incoming.value, order: order.value };
  const points = new Map<Site, number[]>();
  for (let index = 0; index < order.value.preorder.length; index += 1) {
    const step = chargeWork(account, 2);
    if (step !== null) return step;
    const position = order.value.preorder[index];
    const block = position === undefined ? undefined : physical(mir, flow, position);
    const site = block === undefined ? undefined : sites.get(block.id);
    if (position === undefined || site === undefined || counts.get(site.check.place) === 1) continue;
    const values = points.get(site);
    const grow = chargeResultEntries(account, values === undefined ? 3 : 1);
    if (grow !== null) return grow;
    if (values === undefined) points.set(site, [position]);
    else values.push(position);
  }
  const rows: BoundsRecheckFact[] = [];
  for (const [site, positions] of points) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const result = proof(mir, flow, site, positions, inputs, account);
    if (result.kind !== "complete") return result;
    if (result.value !== null) {
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return keep;
      rows.push(result.value);
    }
  }
  return orderRows(rows, (left, right) => left.node - right.node || left.check - right.check, account);
};
