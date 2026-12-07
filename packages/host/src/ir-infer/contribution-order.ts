import type { ContributionKey, ContributionRole } from "./contract.js";

function compareNumber(left: number, right: number): number {
  if (Object.is(left, right)) return 0;
  if (Number.isNaN(left)) return 1;
  if (Number.isNaN(right)) return -1;
  if (left === 0 && right === 0) return Object.is(left, -0) ? -1 : 1;
  return left < right ? -1 : 1;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function roleOrder(role: ContributionRole): readonly [number, number, number] {
  switch (role.kind) {
    case "equality": return [0, role.direction === "left-to-right" ? 0 : 1, 0];
    case "flow": return [1, 0, 0];
    case "selection": return [2, 0, 0];
    case "argument-flow": return [3, role.argument, role.component];
    case "receiver-flow": return [4, 0, 0];
    case "context-flow": return [5, role.argument, role.parameter];
    case "closure-result-flow": return [6, role.argument, role.result];
    case "application-result": return [7, 0, 0];
    case "member": return [8, 0, 0];
    case "index": return [9, 0, 0];
    case "operator": return [10, 0, 0];
    case "literal": return [11, 0, 0];
    case "protocol": return [12, 0, 0];
    case "refinement": return [13, 0, 0];
    case "discharge": return [14, 0, 0];
    case "default": return [15, 0, 0];
    case "construction": return [16, 0, 0];
  }
}

export function compareContribution(left: ContributionKey, right: ContributionKey): number {
  const owner = compareText(left.node.body, right.node.body) || compareNumber(left.node.node, right.node.node);
  if (owner !== 0) return owner;
  if (!Object.is(left.candidate, right.candidate)) {
    if (left.candidate === null) return -1;
    if (right.candidate === null) return 1;
    const candidate = compareNumber(left.candidate, right.candidate);
    if (candidate !== 0) return candidate;
  }
  const first = roleOrder(left.role);
  const second = roleOrder(right.role);
  return compareNumber(first[0], second[0]) || compareNumber(first[1], second[1]) || compareNumber(first[2], second[2]);
}
