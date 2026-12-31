/** [lld]
 * Owns: What a rule does when an operation takes its inputs, gives its result, or control leaves a scope
 * Excludes: Order of operations
 */

import type { Id } from "../../base/identity/id.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Facts } from "../../flow/facts.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Recording } from "../state/recording.js";
import type { Departing } from "./waiting.js";

export interface Rule<K, V> {
    skips(operation: OperationId): boolean;
    take(this: mut<this>, facts: mut<Facts<K, V>>, operation: OperationId, reports: mut<Reports>): boolean;
    give(this: mut<this>, facts: mut<Facts<K, V>>, operation: OperationId, reports: mut<Reports>): boolean;
    enter(this: mut<this>, facts: mut<Facts<K, V>>, choice: OperationId, taken: boolean): void;
    /** [lld] Carry crossings made by ordered releases into both the continuation and a failed release.
     * Scope removal still belongs to quit or forget.
     */
    leave(this: mut<this>, facts: mut<Facts<K, V>>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean;
    spills(scope: ScopeId | null, operation: OperationId): boolean;
    end(key: Id<K>): OperationId | null;
    quit(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean;
    forget(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean;
    record(this: mut<this>, recording: Recording): void;
    /** [lld] Visit each handler or finalizer entry, including normal fallthrough into a finalizer. */
    arrive(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        protect: OperationId,
        departing: Departing,
        reports: mut<Reports>,
    ): boolean;
    resume(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        protect: OperationId,
        departing: Departing,
        reports: mut<Reports>,
    ): boolean;
    abandon(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean;
    lose(
        this: mut<this>,
        facts: mut<Facts<K, V>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean;
    mark(): uint32;
    rewind(this: mut<this>, mark: uint32): void;
}
