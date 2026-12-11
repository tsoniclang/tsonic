import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork, orderGraph } from "../dataflow/index.js";
import { throwInvariant } from "../diag/index.js";
import type { ExecutionDependency, SummaryKey } from "../ir-facts/contract.js";
import { admitSummaryIdentity, summaryKey } from "../ir-facts/index.js";
import type { NodeId } from "../ids/contract.js";

type BodyOperation = Extract<SummaryKey, { readonly kind: "body" }>;

export type ReturnedCodeUse = {
  readonly caller: BodyOperation;
  readonly producer: NodeId;
  readonly reason: "call" | "dispatch" | "code";
  readonly invoke: (factory: BodyOperation) => DataflowStop | null;
} & (
  | { readonly kind: "inline" }
  | { readonly kind: "placed"; readonly declaration: NodeId; readonly placed: (initializer: BodyOperation) => DataflowResult<boolean> }
);

interface SelectedEdge {
  caller: string;
  reason: ExecutionDependency["reason"];
  readonly use: ReturnedCodeUse;
  target: BodyOperation | null;
  ambiguous: boolean;
}

export function settleReturnedCode(account: DataflowAccount, dependencies: readonly ExecutionDependency[],
  uses: readonly ReturnedCodeUse[]): DataflowStop | null {
  const setup = chargeResultEntries(account, 2);
  if (setup !== null) return setup;
  const index = new Map<NodeId, SelectedEdge[]>();
  const ordered: SelectedEdge[] = [];
  const want = (node: NodeId, row: SelectedEdge) => {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const list = index.get(node);
    const keep = chargeResultEntries(account, list === undefined ? 3 : 1);
    if (keep !== null) return keep;
    if (list === undefined) index.set(node, [row]);
    else list.push(row);
    return null;
  };
  const match = () => {
    for (let position = 0; position < dependencies.length; ++position) {
      const read = chargeWork(account, 2);
      if (read !== null) return read;
      const edge = dependencies[position];
      if (edge === undefined) return fail("Selected execution edges are dense.");
      const list = index.get(edge.at.node);
      if (list === undefined) continue;
      let key: string | null = null;
      for (let slot = 0; slot < list.length; ++slot) {
        const step = chargeWork(account, 2);
        if (step !== null) return step;
        const row = list[slot];
        if (row === undefined) return fail("Saved callable requests are dense.");
        if (edge.reason !== row.reason) continue;
        if (key === null) {
          const owner: BodyOperation = { kind: "body", execution: edge.dependent };
          const identity = admitSummaryIdentity(owner, account);
          if (identity !== null) return identity;
          key = summaryKey(owner);
        }
        const compare = chargeWork(account, key.length + row.caller.length);
        if (compare !== null) return compare;
        if (key !== row.caller) continue;
        if (row.target !== null || edge.target.kind !== "body") row.ambiguous = true;
        else row.target = edge.target;
      }
    }
    return null;
  };
  for (let position = 0; position < uses.length; ++position) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const use = uses[position];
    if (use === undefined) return fail("Saved callable uses are dense.");
    const retain = admitSummaryIdentity(use.caller, account) ?? chargeResultEntries(account, 2);
    if (retain !== null) return retain;
    const row: SelectedEdge = { caller: summaryKey(use.caller), reason: use.kind === "placed" ? "initializer" : use.reason,
      use, target: null, ambiguous: false };
    ordered.push(row);
    if (use.kind === "placed") {
      const stop = want(use.declaration, row);
      if (stop !== null) return stop;
    }
  }
  if (index.size !== 0) {
    const placed = match();
    if (placed !== null) return placed;
    index.clear();
  }
  for (const row of ordered) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    if (row.use.kind === "inline") {
      const stop = want(row.use.producer, row);
      if (stop !== null) return stop;
      continue;
    }
    if (row.target === null || row.ambiguous) continue;
    const initializer = row.target;
    row.target = null;
    const checked = row.use.placed(initializer);
    if (checked.kind !== "complete") return checked;
    if (!checked.value) continue;
    const identity = admitSummaryIdentity(initializer, account);
    if (identity !== null) return identity;
    row.caller = summaryKey(initializer);
    row.reason = row.use.reason;
    const stop = want(row.use.producer, row);
    if (stop !== null) return stop;
  }
  if (index.size === 0) return null;
  const supplied = match();
  if (supplied !== null) return supplied;
  for (const row of ordered) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    if (row.target === null || row.ambiguous) continue;
    const stop = row.use.invoke(row.target);
    if (stop !== null) return stop;
  }
  return null;
}

interface ReadyOperationCut {
  readonly operations: readonly boolean[];
  readonly dependencies: ReadonlySet<number>;
}

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

export function readyOperationCut(account: DataflowAccount, identities: readonly string[], rootCount: number,
  dependencies: readonly ExecutionDependency[], unavailable: readonly number[]): DataflowResult<ReadyOperationCut> {
  const setup = chargeResultEntries(account, 5);
  if (setup !== null) return setup;
  const ordinal = new Map<string, number>();
  const incoming: number[][] = [];
  const outgoing: number[][] = [];
  for (let position = 0; position < identities.length; position += 1) {
    const paid = chargeWork(account, 1) ?? chargeResultEntries(account, 5);
    if (paid !== null) return paid;
    const key = identities[position];
    if (key === undefined || ordinal.has(key)) return fail("The candidate execution identities must be dense and unique.");
    ordinal.set(key, position);
    incoming.push([]);
    outgoing.push([]);
  }
  const from: number[] = [];
  const to: number[] = [];
  for (let position = 0; position < dependencies.length; position += 1) {
    const row = chargeWork(account, 1);
    if (row !== null) return row;
    const edge = dependencies[position];
    if (edge === undefined) return fail("The discovered dependency inventory must be dense.");
    const dependent: SummaryKey = { kind: "body", execution: edge.dependent };
    const paid = admitSummaryIdentity(dependent, account) ?? admitSummaryIdentity(edge.target, account);
    if (paid !== null) return paid;
    const origin = ordinal.get(summaryKey(dependent));
    const target = ordinal.get(summaryKey(edge.target));
    if (origin === undefined || target === undefined) return fail("A discovered dependency must retain its two actual candidate operations.");
    if (edge.dependent.instance.body !== edge.at.body) return fail("A discovered dependency must retain its actual caller occurrence.");
    const retained = chargeResultEntries(account, 4);
    if (retained !== null) return retained;
    const successors = outgoing[origin];
    const predecessors = incoming[target];
    if (successors === undefined || predecessors === undefined) return fail("The qualified adjacency vectors must retain their actual endpoints.");
    successors.push(target);
    predecessors.push(origin);
    from.push(origin);
    to.push(target);
  }
  const denied = orderGraph({ successors: incoming }, unavailable, account);
  if (denied.kind !== "complete") return denied;
  const reserve = chargeResultEntries(account, 1);
  if (reserve !== null) return reserve;
  const roots: number[] = [];
  for (let index = 0; index < rootCount; index += 1) {
    const paid = chargeWork(account, 1);
    if (paid !== null) return paid;
    if (denied.value.reachable[index] !== false) continue;
    const retained = chargeResultEntries(account, 1);
    if (retained !== null) return retained;
    roots.push(index);
  }
  const reached = orderGraph({ successors: outgoing }, roots, account);
  if (reached.kind !== "complete") return reached;
  const edgeSetup = chargeResultEntries(account, 2);
  if (edgeSetup !== null) return edgeSetup;
  const edges = new Set<number>();
  for (let position = 0; position < from.length; position += 1) {
    const paid = chargeWork(account, 1);
    if (paid !== null) return paid;
    const source = from[position];
    const target = to[position];
    if (source === undefined || target === undefined) return fail("The qualified dependency positions must remain dense.");
    if (!reached.value.reachable[source]) continue;
    if (!reached.value.reachable[target] || denied.value.reachable[target])
      return fail("A surviving execution cannot depend on an unavailable answer.");
    const retained = chargeResultEntries(account, 1);
    if (retained !== null) return retained;
    edges.add(position);
  }
  return { kind: "complete", value: { operations: reached.value.reachable, dependencies: edges } };
}
