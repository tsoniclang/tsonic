import { Id } from "@base/identity/id";
import type { Edge } from "@core/bodies/edge";
import type { Verified } from "@core/bodies/verified";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";

// One stretch of an exit between two finalizers. The verifier supplies
// the continuations, including which edges leave a loop or reach a catch.
export class Passage implements ImplicitlyCopyable {
    readonly edge: Edge;
    readonly from: OperationId | null;
    readonly to: OperationId | null;
    readonly number: uint32;

    constructor(edge: Edge, from: OperationId | null, to: OperationId | null, number: uint32) {
        this.edge = edge;
        this.from = from;
        this.to = to;
        this.number = number;
    }

    includes(outline: Outline, scope: ScopeId): boolean {
        const owner = outline.owner(outline.scope(scope));
        const from = this.from;
        const to = this.to;
        if (owner === 0) return to === null;
        const operation = new Id<OperationRow>(owner - 1);
        if (from !== null && outline.contains(from, operation)) return false;
        return to === null || outline.contains(to, operation);
    }
}

export function passage(outline: Outline, code: Verified, edge: Edge, from: OperationId | null): Passage {
    let block = outline.spot(from === null ? edge.operation : from).block;
    while (block !== 0) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        const waiting = code.facts.operations.at(owner).continuations;
        for (let index: uint32 = 0; index < waiting.count; index += 1) {
            const row = code.facts.continuations.at(code.facts.pool.at(waiting, index));
            if (row.edge.same(edge)) return new Passage(edge, from, owner, index + 1);
        }
        block = outline.spot(owner).block;
    }
    return new Passage(edge, from, null, 0);
}
