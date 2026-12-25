import { Id } from "../../base/identity/id.js";
import { Protect } from "../../core/operations/control.js";
import { type Edge, wayClosed, wayLeft } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { ReleaseListId, ScopeExit } from "../../core/bodies/release.js";
import type { Run } from "../../core/storage/run.js";
import type { Verified } from "../../core/bodies/verified.js";
import { appendRow, createList, type List, replaceRow, rowAt } from "../../platform/list.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import { type Exits, failure } from "./exits.js";
import type { Outline, Spot } from "../rows/outline.js";

class TryForm implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: TryForm): boolean { return this.label === other.label; }
}

export type { TryForm };

// Only a failure needs the releases.
export const catchForm = new TryForm("catch");
// Closing, or a way out through a written finalizer, needs them as well.
export const finallyForm = new TryForm("finally");

// The operations of a scope that its `try` contains: positions in the body of the scope, both included.
export class Region implements ImplicitlyCopyable {
    readonly block: uint32;
    readonly first: uint32;
    readonly last: uint32;
    readonly form: TryForm;

    constructor(block: uint32, first: uint32, last: uint32, form: TryForm) {
        this.block = block;
        this.first = first;
        this.last = last;
        this.form = form;
    }
}

// The regions of all scopes. An inner scope comes first, because its form decides about the ones around it.
export class Regions {
    private rows: List<Region | null>;

    constructor(code: Verified, outline: Outline, exits: Exits) {
        this.rows = createList<Region | null>();
        for (let position: uint32 = 0; position < code.body.rows.scopes.count(); position += 1) appendRow<Region | null>(this.rows, null);
        for (let block = outline.count(); block > 0; block -= 1) {
            const scope = outline.scopeOf(block - 1);
            if (scope === null) continue;
            const row = this.region(code, outline, exits, scope);
            replaceRow<Region | null>(this.rows, scope.position, row);
        }
    }

    at(scope: ScopeId): Region | null { return rowAt(this.rows, scope.position); }

    // The region that contains the position, or null.
    around(outline: Outline, spot: Spot): Region | null {
        const scope = outline.scopeOf(spot.block);
        const region = scope === null ? null : this.at(scope);
        return region === null || spot.position < region.first || spot.position > region.last ? null : region;
    }

    private region(code: Verified, outline: Outline, exits: Exits, scope: ScopeId): Region | null {
        const block = outline.scope(scope);
        const run = code.facts.scopes.at(scope);
        let result: Region | null = null;
        for (let position: uint32 = 0; position < run.count; position += 1) {
            const id = code.facts.pool.at(run, position);
            if (!exits.matters(id)) continue;
            const edge = code.facts.exits.at(id).edge;
            const form = this.formOf(code, outline, exits, block, edge);
            if (form !== null) result = extend(result, block, outline.inBlock(edge.operation, block), form);
        }
        if (result === null) return null;
        const whole = result.form.same(finallyForm) || sameList(code, outline, exits, run, result);
        return whole ? new Region(block, result.first, outline.size(block) - 1, finallyForm) : result;
    }

    // The form that the edge needs, or null if its releases can be written in place.
    private formOf(code: Verified, outline: Outline, exits: Exits, block: uint32, edge: Edge): TryForm | null {
        if (failure(code, edge)) return catchForm;
        if (edge.way.same(wayClosed)) return finallyForm;
        return edge.way.same(wayLeft) && this.crosses(code, outline, exits, block, edge) ? finallyForm : null;
    }

    // Whether a finalizer runs between the operation and the end of the scope, a written one or that of an inner scope,
    // or whether a handler in between could catch an error of the releases.
    private crosses(code: Verified, outline: Outline, exits: Exits, block: uint32, edge: Edge): boolean {
        let spot = outline.spot(edge.operation);
        while (spot.block !== block) {
            const region = this.around(outline, spot);
            if (region !== null && region.form.same(finallyForm)) return true;
            const owner = new Id<OperationRow>(outline.owner(spot.block) - 1);
            const operation = code.body.rows.operations.at(owner).operation;
            // The finalizer does not run again when it leaves by itself.
            if (is<Protect>(operation) && operation.finalizer !== null && !outline.last(spot.block)) return true;
            if (is<Protect>(operation) && operation.handler !== null && spot.block === outline.inside(owner)
                && exits.endThrows(edge.operation)) return true;
            spot = outline.spot(owner);
        }
        return false;
    }
}

// Whether every way out of the scope is in the region or after it, and has the same list. One of them is not a failure.
function sameList(code: Verified, outline: Outline, exits: Exits, run: Run<ScopeExit>, region: Region): boolean {
    let list: ReleaseListId | null = null;
    let some = false;
    let normal = false;
    for (let position: uint32 = 0; position < run.count; position += 1) {
        const id = code.facts.pool.at(run, position);
        if (!exits.happens(id)) continue;
        const exit = code.facts.exits.at(id);
        const own = exit.releases;
        if (!some) list = own;
        else if (own === null ? list !== null : list === null || !own.same(list)) return false;
        some = true;
        if (outline.inBlock(exit.edge.operation, region.block) < region.first) return false;
        if (!failure(code, exit.edge)) normal = true;
    }
    return normal;
}

function extend(known: Region | null, block: uint32, position: uint32, form: TryForm): Region {
    if (known === null) return new Region(block, position, position, form);
    const first = position < known.first ? position : known.first;
    const last = position > known.last ? position : known.last;
    return new Region(block, first, last, known.form.same(finallyForm) ? finallyForm : form);
}
