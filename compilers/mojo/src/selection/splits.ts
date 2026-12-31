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

    constructor(statements: owned<Uint32Vector>, bindings: owned<Uint32Vector>) {
        this.statements = move(statements);
        this.bindings = move(bindings);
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
    private readonly fields: PairIndex;
    // The records whose whole end depends on such flags.
    private readonly records: PairIndex;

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
    for (let i: uint32 = 0; i < walk.sites.count(); i += 4) {
        const owner = walk.sites.at(i + 1);
        if (
            candidate(body, owner, loose) &&
            walk.refilled.at(owner) < bound(walk, owner, walk.sites.at(i + 2)) &&
            (walk.sites.at(i + 3) !== 0 || walk.whole.at(owner) < bound(walk, owner, walk.sites.at(i + 2)))
        ) {
            statements.append(walk.sites.at(i));
            bindings.append(owner);
        }
    }
    return bindings.count() === 0 ? null : new Splits(move(statements), move(bindings));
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
