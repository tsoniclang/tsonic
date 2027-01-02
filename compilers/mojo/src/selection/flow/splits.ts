import { Uint32Vector } from "@base/identity/uint32-vector";
import { PairIndex } from "@base/identity/pair-index";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import { move, type mut, type owned, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Order } from "./order.js";

export class Splits {
    private readonly statements: Uint32Vector;
    private readonly bindings: Uint32Vector;
    private readonly paths: Uint32Vector;

    constructor(statements: owned<Uint32Vector>, bindings: owned<Uint32Vector>, paths: owned<Uint32Vector>) {
        this.statements = move(statements);
        this.bindings = move(bindings);
        this.paths = move(paths);
    }
    path(row: uint32): uint32 | null {
        const path = this.paths.at(row);
        return path === 0xffff_ffff ? null : path;
    }
    count(): uint32 {
        return this.bindings.count();
    }
    at(row: uint32, statement: StatementRef): uint32 | null {
        return this.statements.at(row) === statement.position ? this.bindings.at(row) : null;
    }
}

// The records of which some fields are there on some ways only, so that a flag decides about their ends.
export class Loose {
    // Record and field, by the position of the binding.
    private fields: PairIndex;
    // The records whose whole end depends on such flags.
    private records: PairIndex;

    constructor() {
        this.fields = new PairIndex();
        this.records = new PairIndex();
    }

    field(this: mut<Loose>, root: BindingRef, field: uint32): void {
        this.fields.insert(root.position, field, 1);
        this.records.insert(root.position, 0, 1);
    }
    record(this: mut<Loose>, root: BindingRef): void {
        this.records.insert(root.position, 0, 1);
    }

    holds(root: uint32, field: uint32): boolean {
        return this.fields.lookup(root, field) !== null;
    }
    any(root: uint32): boolean {
        return this.records.lookup(root, 0) !== null;
    }
}

function candidate(body: SelectedBody, position: uint32, loose: Loose): boolean {
    const row = rowAt(body.bindings, position);
    return row.storage.partial && row.mode.owned() && (row.name !== null || loose.any(position));
}

export function splitsOf(body: SelectedBody, walk: Order, loose: Loose): Splits | null {
    let found = false;
    for (let i: uint32 = 0; i < rowCount(body.bindings) && !found; i += 1) {
        found = candidate(body, i, loose);
    }
    // A step of a frame writes its variables once for all of its segments.
    if (!found || body.canSuspend) {
        return null;
    }
    let statements = new Uint32Vector(0xffff_ffff);
    let bindings = new Uint32Vector(0xffff_ffff);
    let paths = new Uint32Vector(0xffff_ffff);
    for (let i: uint32 = 0; i < walk.sites.count(); i += 6) {
        const owner = walk.sites.at(i + 1);
        if (
            candidate(body, owner, loose) &&
            leaves(walk, owner, walk.sites.at(i + 4), walk.sites.at(i + 2)) &&
            (walk.sites.at(i + 3) !== 0 || walk.whole.at(owner) < bound(walk, owner, walk.sites.at(i + 2)))
        ) {
            statements.append(walk.sites.at(i));
            bindings.append(owner);
            paths.append(walk.sites.at(i + 3) !== 0 ? walk.sites.at(i + 5) : 0xffff_ffff);
        }
    }
    return bindings.count() === 0 ? null : new Splits(move(statements), move(bindings), move(paths));
}

// Keep a refilled field in place. A distinct sibling can be refilled in its own local.
function leaves(walk: Order, owner: uint32, field: uint32, start: uint32): boolean {
    const first = bound(walk, owner, start);
    if (walk.refilled.at(owner) < first) {
        return true;
    }
    for (let i: uint32 = 0; i < walk.writes.count(); i += 3) {
        const at = walk.writes.at(i + 2);
        if (walk.writes.at(i) !== owner || at < first) {
            continue;
        }
        const written = walk.writes.at(i + 1);
        if (
            written === field ||
            (written === 0xffff_ffff &&
                !(at > start && walk.whole.at(owner) < start) &&
                !nextIteration(walk, start, at))
        ) {
            return false;
        }
    }
    return true;
}

// A whole replacement on the back edge still assigns the original binding.
function nextIteration(walk: Order, start: uint32, at: uint32): boolean {
    for (let i: uint32 = 0; i < walk.loops.count(); i += 3) {
        if (walk.loops.at(i + 1) <= start && start < at && at <= walk.loops.at(i + 2)) {
            return true;
        }
    }
    return false;
}

// The first order that a way through this statement can reach again.
function bound(walk: Order, owner: uint32, start: uint32): uint32 {
    let first = start;
    for (let i: uint32 = 0; i < walk.loops.count(); i += 3) {
        const from = walk.loops.at(i + 1);
        if (from <= start && start <= walk.loops.at(i + 2) && from > walk.declared.at(owner) && from < first) {
            first = from;
        }
    }
    return first;
}
