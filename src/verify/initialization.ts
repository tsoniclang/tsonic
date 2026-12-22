import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { Test } from "../core/compute.js";
import type { Edge } from "../core/edge.js";
import { Inputs, resultOf } from "../core/inputs.js";
import type { ScopeId } from "../core/marks.js";
import type { Operation, OperationId, OperationRow } from "../core/operation.js";
import type { PlaceId } from "../core/place.js";
import type { ReleaseStep } from "../core/release.js";
import { Run } from "../core/run.js";
import type { Slot, SlotId } from "../core/slot.js";
import { Borrow, Copy, Move, Write } from "../core/transfer.js";
import type { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { Exits } from "./exits.js";
import type { Rule } from "./rule.js";

// The slot holds a value. A slot without this fact is empty, or what it holds comes from a read that was refused.
export class Ready implements ImplicitlyCopyable {
    constructor() {}
}

function ready(): Id<Ready> { return new Id<Ready>(0); }

// The place that an operation reads because the source names it.
function readPlace(operation: Operation): PlaceId | null {
    if (is<Copy>(operation)) return operation.place;
    if (is<Move>(operation)) return operation.place;
    if (is<Borrow>(operation)) return operation.place;
    return is<Test>(operation) ? operation.place : null;
}

export class Initialization implements Rule<Slot, Ready>, Merge<Slot, Ready> {
    private readonly body: borrow<Body, body>;
    private inputs: Inputs;
    // Everything that the current operation reads is ready.
    private sound: boolean;
    // Operations that read a named slot too early, each once.
    misread: IdList<OperationRow>;
    private reported: Uint32Vector;
    exits: Exits;

    constructor(body: Body) {
        const count = body.rows.operations.count();
        let reported = new Uint32Vector(count);
        for (let row: uint32 = 0; row < count; row += 1) reported.append(0);
        this.body = body;
        this.inputs = new Inputs();
        this.sound = true;
        this.misread = new IdList<OperationRow>();
        this.reported = move(reported);
        this.exits = new Exits();
    }

    begin(facts: mut<Facts<Slot, Ready>>): void {
        this.fill(facts, this.body.inputs);
        this.fill(facts, this.body.captures);
    }

    private fill(facts: mut<Facts<Slot, Ready>>, slots: Run<Slot>): void {
        for (let position: uint32 = 0; position < slots.count; position += 1) {
            facts.set(this.body.rows.pool.at(slots, position), ready());
        }
    }

    // The named slot that a refused operation reads.
    culprit(operation: OperationId): SlotId | null {
        const place = readPlace(this.body.rows.operations.at(operation).operation);
        if (place === null) return null;
        const root = this.body.rows.places.at(place).root;
        if (!is<Id<Slot>>(root)) return null;
        return this.body.rows.slots.at(root).name === null ? null : root;
    }

    take(this: mut<Initialization>, facts: mut<Facts<Slot, Ready>>, operation: OperationId): void {
        this.inputs.read(this.body.rows, this.body.rows.operations.at(operation).operation);
        this.sound = true;
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            if (facts.get(this.inputs.at(position).slot) === null) this.sound = false;
        }
        if (this.sound || this.reported.at(operation.position) !== 0) return;
        const slot = this.culprit(operation);
        if (slot === null || facts.get(slot) !== null) return;
        this.reported.replace(operation.position, 1);
        this.misread.append(operation);
    }

    give(this: mut<Initialization>, facts: mut<Facts<Slot, Ready>>, operation: OperationId): void {
        const row = this.body.rows.operations.at(operation).operation;
        const result = resultOf(row);
        if (result !== null) facts.set(result, this.sound ? ready() : null);
        if (!is<Write>(row) || !this.sound) return;
        const place = this.body.rows.places.at(row.place);
        const root = place.root;
        if (is<Id<Slot>>(root) && place.steps.count === 0) facts.set(root, ready());
    }

    leave(this: mut<Initialization>, facts: Facts<Slot, Ready>, scope: ScopeId, edge: Edge): void {
        this.exits.record(scope, edge, new Run<ReleaseStep>(0, 0));
    }

    merge(this: mut<Initialization>, key: SlotId, left: Id<Ready> | null, right: Id<Ready> | null): Id<Ready> | null {
        return left === null || right === null ? null : ready();
    }
}
