import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Call, elementUse } from "../../core/operations/call.js";
import { Leave, ReturnExit, ThrowExit } from "../../core/operations/control.js";
import { type Edge, wayCompleted, wayFailed, wayLeft, wayReleased } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { ReleaseListId, ScopeExit } from "../../core/bodies/release.js";
import type { Facts, Verified } from "../../core/bodies/verified.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { hasElements, hasEntries, kindMap } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { Outline } from "../rows/outline.js";
import type { Releases } from "./releases.js";
import type { Releasing } from "./releasing.js";

export type ExitId = Id<ScopeExit>;

// Whether the handler of the scope catches what comes over the edge. A `throw` is a failure too.
export function failure(code: Verified, edge: Edge): boolean {
    if (edge.way.same(wayFailed) || edge.way.same(wayReleased)) return true;
    const operation = code.body.rows.operations.at(edge.operation).operation;
    return edge.way.same(wayLeft) && is<Leave>(operation) && is<ThrowExit>(operation.exit);
}

// Whether the call releases elements of a list, or values of a map, with a release that can fail.
function shortens(types: Types, releasing: Releasing, call: Call): boolean {
    const target = elementUse(call.target);
    if (target === null || !target.operation.effect.elements.releases) return false;
    const kind = types.kind(target.type);
    if (!hasElements(kind) && !hasEntries(kind)) return false;
    return releasing.throws(types.argument(target.type, kind.same(kindMap) ? 1 : 0));
}

// The exits of each operation, from the inner scope to the outer ones.
export class Exits {
    // One more than the first exit of an operation, or zero, and the same for the exit after another one.
    private firsts: Uint32Vector;
    private rest: Uint32Vector;
    private needs: Uint32Vector;
    // The previous value of a `Write` can fail to close.
    private previous: Uint32Vector;
    // The operation releases elements of a list, and that can fail.
    private shortening: Uint32Vector;
    // The operation ends scopes, and a release of them can fail.
    private ending: Uint32Vector;
    private returns: Uint32Vector;
    // The exits whose edge exists with the closed types of this program.
    private real: Uint32Vector;

    constructor(code: Verified, types: Types, releasing: Releasing, releases: Releases, outline: Outline) {
        const operations = code.body.rows.operations.count();
        const exits = code.facts.exits.count();
        this.firsts = zeros(operations);
        this.rest = zeros(exits);
        this.needs = zeros(exits);
        this.previous = zeros(operations);
        this.shortening = zeros(operations);
        this.ending = zeros(operations);
        this.returns = zeros(operations);
        this.real = zeros(exits);
        for (let position: uint32 = 0; position < operations; position += 1) {
            const facts = code.facts.operations.at(new Id<OperationRow>(position));
            if (releases.throws(releases.of(facts.previous))) this.previous.replace(position, 1);
            const operation = code.body.rows.operations.at(new Id<OperationRow>(position)).operation;
            if (is<Leave>(operation) && is<ReturnExit>(operation.exit)) this.returns.replace(position, 1);
            if (is<Call>(operation) && shortens(types, releasing, operation)) this.shortening.replace(position, 1);
        }
        // A block has a larger number than the one around it, so the inner scopes come to the front of each list.
        for (let block: uint32 = 0; block < outline.count(); block += 1) {
            const scope = outline.scopeOf(block);
            if (scope !== null) this.scope(code, releases, scope);
        }
        for (let position: uint32 = 0; position < exits; position += 1) {
            if (this.exists(outline, code.facts.exits.at(new Id<ScopeExit>(position)))) this.real.replace(position, 1);
        }
    }

    private scope(this: mut<Exits>, code: Verified, releases: Releases, scope: ScopeId): void {
        const run = code.facts.scopes.at(scope);
        for (let position: uint32 = 0; position < run.count; position += 1) {
            const id = code.facts.pool.at(run, position);
            const exit = code.facts.exits.at(id);
            const operation = exit.edge.operation.position;
            const first = this.firsts.at(operation);
            this.rest.replace(id.position, first);
            this.firsts.replace(operation, id.position + 1);
            const list = releases.of(exit.releases);
            if (list !== 0) this.needs.replace(id.position, 1);
            const way = exit.edge.way;
            const leaves = way.same(wayCompleted) || way.same(wayLeft);
            if (leaves && releases.throws(list)) this.ending.replace(operation, 1);
        }
    }

    private exists(outline: Outline, exit: ScopeExit): boolean {
        if (!exit.edge.way.same(wayReleased)) return true;
        const operation = exit.edge.operation;
        if (this.previous.at(operation.position) !== 0 || this.shortening.at(operation.position) !== 0) return true;
        // For the scope of the operation itself the edge belongs to the previous value, or to the result of a return.
        const inner = outline.spot(operation).block !== outline.scope(exit.scope);
        return this.ending.at(operation.position) !== 0 && (inner || this.returns.at(operation.position) !== 0);
    }

    first(operation: OperationId): ExitId | null { return this.known(this.firsts.at(operation.position)); }
    after(exit: ExitId): ExitId | null { return this.known(this.rest.at(exit.position)); }
    private known(value: uint32): ExitId | null { return value === 0 ? null : new Id<ScopeExit>(value - 1); }

    happens(exit: ExitId): boolean { return this.real.at(exit.position) !== 0; }
    // Whether the edge exists and something has to be released on it.
    matters(exit: ExitId): boolean { return this.happens(exit) && this.needs.at(exit.position) !== 0; }

    // Whether the exit releases the result of a return after a release that has failed.
    abandons(facts: Facts, exit: ExitId): boolean {
        const edge = facts.exits.at(exit).edge;
        return edge.way.same(wayReleased) && this.returns.at(edge.operation.position) !== 0;
    }

    // The list for the result if a release fails after a return, or null.
    late(facts: Facts, exit: ExitId): ReleaseListId | null {
        const row = facts.exits.at(exit);
        if (!row.edge.way.same(wayLeft)) return null;
        let next = this.first(row.edge.operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.after(id);
            const other = facts.exits.at(id);
            if (other.scope.same(row.scope) && other.edge.way.same(wayReleased) && this.happens(id)) return other.releases;
        }
        return null;
    }

    replacedThrows(operation: OperationId): boolean { return this.previous.at(operation.position) !== 0; }
    shortensThrows(operation: OperationId): boolean { return this.shortening.at(operation.position) !== 0; }
    endThrows(operation: OperationId): boolean { return this.ending.at(operation.position) !== 0; }
}
