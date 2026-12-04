import type { DataflowAccount, DataflowResult } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork, orderGraph } from "../dataflow/index.js";
import { throwInvariant } from "../diag/index.js";
import type { ExecutionDependency, SummaryKey } from "../ir-facts/contract.js";
import { admitSummaryIdentity, summaryKey } from "../ir-facts/index.js";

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
