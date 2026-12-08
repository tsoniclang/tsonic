import type { NodeRef } from "../ids/contract.js";
import type { Execution, IteratorCallRole, IteratorReadRole } from "../ir-types/contract.js";
import type { SummaryKey } from "./relations-data.js";

export type DeclaredExecutionRole = "call" | "getter" | "setter" | IteratorCallRole | IteratorReadRole;
export type ExecutionDependencyReason = DeclaredExecutionRole | "constructor" | "initializer" | "activation" | "formation" | "dispatch" | "code" | "protocol";

export interface ExecutionDependency {
  readonly dependent: Execution;
  readonly at: NodeRef;
  readonly reason: ExecutionDependencyReason;
  readonly target: SummaryKey;
}

export interface RequiredOperations {
  readonly operations: readonly SummaryKey[];
  readonly dependencies: readonly ExecutionDependency[];
}

export type DependencyComponent =
  | { readonly kind: "declared"; readonly operation: number }
  | { readonly kind: "body"; readonly members: readonly number[]; readonly rows: readonly number[]; readonly dependencies: readonly number[] };

export interface DependencyInventory extends RequiredOperations {
  readonly components: readonly DependencyComponent[];
}
