import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type Edge, wayLeft, wayReleased } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Continuation, ScopeExit } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { type ExitId, type Exits, failure } from "./exits.js";
import type { Outline } from "../rows/outline.js";
import { finallyForm, type Region } from "./regions.js";
import type { Releases } from "./releases.js";

// The different cases of one region. A case is a list, and a second one that is released if an error goes on after the first.
// After `sort` those with a short list are first, and the position of a case is its number.
export class Cases {
    // The lists in the order in which they were found.
    private lists: Uint32Vector;
    private lates: Uint32Vector;
    private known: PairIndex;
    // The list for each number, and the number of each list by its position in `lists`.
    private order: Uint32Vector;
    private numbers: Uint32Vector;

    constructor() {
        this.lists = new Uint32Vector(0xffff_ffff);
        this.lates = new Uint32Vector(0xffff_ffff);
        this.known = new PairIndex();
        this.order = new Uint32Vector(0xffff_ffff);
        this.numbers = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 { return this.lists.count(); }
    at(number: uint32): uint32 { return this.lists.at(this.order.at(number)); }
    late(number: uint32): uint32 { return this.lates.at(this.order.at(number)); }

    add(this: mut<Cases>, list: uint32, late: uint32): void {
        const next = this.lists.count();
        if (this.known.insert(list, late, next) !== null) return;
        this.lists.append(list);
        this.lates.append(late);
    }

    // The number of a case, or null if the region does not need it.
    number(list: uint32, late: uint32): uint32 | null {
        const position = this.known.lookup(list, late);
        return position === null ? null : this.numbers.at(position);
    }

    // Lists of the same length stay in their order.
    sort(this: mut<Cases>, releases: Releases): void {
        const count = this.lists.count();
        let longest: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const length = releases.count(this.lists.at(position));
            if (length > longest) longest = length;
        }
        // By length: one more than the first list, and by list the next one.
        let heads = zeros(longest + 1);
        let rest = zeros(count);
        for (let position = count; position > 0; position -= 1) {
            const length = releases.count(this.lists.at(position - 1));
            const next = heads.at(length);
            rest.replace(position - 1, next);
            heads.replace(length, position);
        }
        this.numbers.extend(count);
        for (let length: uint32 = 0; length <= longest; length += 1) {
            for (let row = heads.at(length); row !== 0; row = rest.at(row - 1)) {
                const number = this.order.count();
                this.numbers.replace(row - 1, number);
                this.order.append(row - 1);
            }
        }
    }
}

// What the variable of a region holds at the end of a finalizer: this number, or with null the value that it had at the beginning.
export class Restored implements ImplicitlyCopyable {
    readonly number: uint32 | null;

    constructor(number: uint32 | null) { this.number = number; }
}

// The number that the variable of a scope has at each exit.
export class Numbers {
    private readonly code: borrow<Verified, code>;
    private readonly outline: borrow<Outline, outline>;
    private readonly exits: borrow<Exits, exits>;
    // One more than the number, or zero if the exit does not need one.
    private values: Uint32Vector;
    // Whether the `try` of the scope releases the list of the exit. If not, the list is written in place. It has a number even so if
    // the `try` catches the errors of the list: that of the empty list.
    private inner: Uint32Vector;

    constructor(code: Verified, outline: Outline, exits: Exits) {
        this.code = code;
        this.outline = outline;
        this.exits = exits;
        this.values = zeros(code.facts.exits.count());
        this.inner = zeros(code.facts.exits.count());
    }

    at(exit: ExitId): uint32 | null {
        const value = this.values.at(exit.position);
        return value === 0 ? null : value - 1;
    }

    // Whether the list of the exit is written in place.
    placed(exit: ExitId): boolean { return this.inner.at(exit.position) === 0; }

    // Whether the exit gives the variable of its scope another number than this one.
    changes(exit: ExitId, known: uint32): boolean {
        const number = this.at(exit);
        return number !== null && number !== known;
    }

    // The number that the variable of the scope has while an edge is on its way out, or null. If a release can fail after a `Leave`,
    // it is that of the failure: control comes to the `try` only then, or the list is the same.
    private leaving(scope: ScopeId, edge: Edge): uint32 | null {
        const throws = edge.way.same(wayLeft) && this.exits.endThrows(edge.operation);
        let number: uint32 | null = null;
        let next = this.exits.first(edge.operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.exits.after(id);
            const exit = this.code.facts.exits.at(id);
            if (!exit.scope.same(scope)) continue;
            const failed = throws && exit.edge.way.same(wayReleased);
            if (failed || (number === null && exit.edge.way.same(edge.way))) number = this.at(id) ?? number;
        }
        return number;
    }

    // Null if no edge that waits for the finalizer needs its number afterwards, or nothing in the finalizer sets another one.
    restored(scope: ScopeId, protect: OperationId, finalizer: uint32): Restored | null {
        const waiting = this.code.facts.operations.at(protect).continuations;
        let some = false;
        let common: uint32 = 0;
        let equal = true;
        for (let position: uint32 = 0; position < waiting.count; position += 1) {
            const continuation = this.code.facts.pool.at<Continuation>(waiting, position);
            const edge = this.code.facts.continuations.at(continuation).edge;
            const number = this.leaving(scope, edge);
            if (number === null) continue;
            if (some && common !== number) equal = false;
            common = number;
            some = true;
        }
        if (!some) return null;
        const result = new Restored(equal ? common : null);
        const run = this.code.facts.scopes.at(scope);
        for (let position: uint32 = 0; position < run.count; position += 1) {
            const exit = this.code.facts.pool.at<ScopeExit>(run, position);
            if (equal ? !this.changes(exit, common) : this.at(exit) === null) continue;
            if (this.outline.within(finalizer, this.code.facts.exits.at(exit).edge.operation)) return result;
        }
        return null;
    }

    private within(region: Region, exit: ExitId): boolean {
        const operation = this.code.facts.exits.at(exit).edge.operation;
        const position = this.outline.inBlock(operation, region.block);
        return position >= region.first && position <= region.last;
    }

    private inside(region: Region, exit: ExitId): boolean {
        if (!this.exits.happens(exit) || !this.within(region, exit)) return false;
        const edge = this.code.facts.exits.at(exit).edge;
        if (!region.form.same(finallyForm)) return failure(this.code, edge);
        // A `finally` has one number for both lists of a return.
        return !edge.way.same(wayReleased) || !this.exits.abandons(this.code.facts, exit);
    }

    private late(releases: Releases, region: Region, exit: ExitId): uint32 {
        return region.form.same(finallyForm) ? releases.of(this.exits.late(this.code.facts, exit)) : 0;
    }

    // Whether a release in place is inside the `try` of its own scope and can fail there.
    private escapes(region: Region, exit: ExitId): boolean {
        const edge = this.code.facts.exits.at(exit).edge;
        const throws = edge.way.same(wayLeft) && this.exits.endThrows(edge.operation);
        return throws && this.exits.late(this.code.facts, exit) === null && this.within(region, exit);
    }

    // Finds the cases of a region and gives their numbers to its exits.
    cases(this: mut<Numbers>, releases: Releases, scope: ScopeId, region: Region): Cases {
        const run = this.code.facts.scopes.at(scope);
        let result = new Cases();
        for (let position: uint32 = 0; position < run.count; position += 1) {
            const exit = this.code.facts.pool.at<ScopeExit>(run, position);
            if (this.inside(region, exit)) {
                const late = this.late(releases, region, exit);
                result.add(releases.of(this.code.facts.exits.at(exit).releases), late);
            } else if (this.escapes(region, exit)) result.add(0, 0);
        }
        result.sort(releases);
        for (let position: uint32 = 0; position < run.count; position += 1) {
            const exit = this.code.facts.pool.at<ScopeExit>(run, position);
            if (!this.inside(region, exit)) {
                const nothing = this.escapes(region, exit) ? result.number(0, 0) : null;
                if (nothing !== null) this.values.replace(exit.position, nothing + 1);
                continue;
            }
            const late = this.late(releases, region, exit);
            const number = result.number(releases.of(this.code.facts.exits.at(exit).releases), late);
            if (number === null) continue;
            this.values.replace(exit.position, number + 1);
            this.inner.replace(exit.position, 1);
        }
        return move(result);
    }
}
