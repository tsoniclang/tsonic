import type { Edge } from "../core/edge.js";
import type { ScopeId } from "../core/marks.js";
import type { OperationId } from "../core/operation.js";
import type { Facts } from "../flow/facts.js";
import type { mut } from "../platform/core.js";

// The walk decides when each of these is called, and joins with the `Merge` of the same class.
// A rule never looks for the next operation.
export interface Rule<K, V> {
    // The operation reads and takes its inputs. An error leaves it in this state.
    take(this: mut<this>, facts: mut<Facts<K, V>>, operation: OperationId): void;
    // It has ended normally. Not called for an operation with blocks and for a `Leave`.
    give(this: mut<this>, facts: mut<Facts<K, V>>, operation: OperationId): void;
    // Control goes out of the scope by this edge. That does not change the state.
    leave(this: mut<this>, facts: Facts<K, V>, scope: ScopeId, edge: Edge): void;
}
