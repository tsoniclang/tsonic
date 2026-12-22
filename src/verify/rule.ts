import type { Edge } from "../core/edge.js";
import type { ScopeId } from "../core/marks.js";
import type { OperationId } from "../core/operation.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Facts } from "../flow/facts.js";
import type { mut, uint32 } from "../platform/core.js";

// The walk decides when each of these is called, and joins with the `Merge` of the same class.
// A rule never looks for the next operation. An answer of false means that a unit of work was refused.
export interface Rule<K, V> {
    // The operation reads and takes its inputs. An error leaves it in this state.
    take(this: mut<this>, facts: mut<Facts<K, V>>, operation: OperationId, reports: mut<Reports>): boolean;
    // It has ended normally. Not called for an operation with blocks and for a `Leave`.
    give(this: mut<this>, facts: mut<Facts<K, V>>, operation: OperationId, reports: mut<Reports>): boolean;
    // Control goes out of the scope by this edge. That does not change the state.
    leave(this: mut<this>, facts: Facts<K, V>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean;
    // Control goes on outside the scope because of this operation, so the slots of the scope hold nothing any more.
    forget(this: mut<this>, facts: mut<Facts<K, V>>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean;
    // How much the rule has recorded. A new round of a loop goes back to what was there at its start.
    mark(): uint32;
    rewind(this: mut<this>, mark: uint32): void;
}
