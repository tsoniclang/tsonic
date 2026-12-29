import type { Id } from "../../base/identity/id.js";
import { Arena } from "../../base/identity/arena.js";
import type { IdList } from "../../base/identity/list.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { Block } from "../storage/block.js";
import type { Capture } from "../operations/build.js";
import { type LoopMark, rootScope, type ScopeId, type ScopeMark } from "../storage/marks.js";
import type { OperationId, OperationRow } from "../operations/operation.js";
import type { NamedElement } from "../operations/parts.js";
import type { MemberField, Place, Step, Taken } from "../storage/place.js";
import { Pool } from "../storage/pool.js";
import { Run, type BodyPool } from "../storage/run.js";
import type { Slot, SlotId } from "../storage/slot.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

// The rows that lowering writes. After that they belong to a `Body` and nothing can change them.
export class BodyRows {
    slots: Arena<Slot>;
    steps: Arena<Step>;
    members: Arena<MemberField>;
    places: Arena<Place>;
    taken: Arena<Taken>;
    captures: Arena<Capture>;
    elements: Arena<NamedElement>;
    operations: Arena<OperationRow>;
    scopes: Arena<ScopeMark>;
    loops: Arena<LoopMark>;
    pool: Pool<BodyPool>;

    constructor() {
        this.slots = new Arena<Slot>();
        this.steps = new Arena<Step>();
        this.members = new Arena<MemberField>();
        this.places = new Arena<Place>();
        this.taken = new Arena<Taken>();
        this.captures = new Arena<Capture>();
        this.elements = new Arena<NamedElement>();
        this.operations = new Arena<OperationRow>();
        this.scopes = new Arena<ScopeMark>();
        this.loops = new Arena<LoopMark>();
        this.pool = new Pool<BodyPool>();
    }

    block(this: mut<BodyRows>, operations: IdList<OperationRow>): Block {
        const run = this.pool.run(operations);
        return new Block(run.first, run.count);
    }

    operation(block: Block, position: uint32): OperationId {
        return this.pool.at(new Run<OperationRow, BodyPool>(block.first, block.count), position);
    }
}

// What the body gives to its caller.
export class Result implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(type: TypeId, content: PassingMode) {
        this.type = type;
        this.content = content;
    }
}

// The body of a function, of an arrow or of a constant that is evaluated by the compiler.
export class Body {
    // Verification records the body error slot and places needed by its releases.
    error: SlotId | null;
    readonly rootScope: ScopeId;
    rows: BodyRows;
    readonly inputs: Run<Slot, BodyPool>;
    readonly captures: Run<Slot, BodyPool>;
    readonly result: Result | null;
    readonly root: Block;

    constructor(
        rows: owned<BodyRows>,
        inputs: Run<Slot, BodyPool>,
        captures: Run<Slot, BodyPool>,
        result: Result | null,
        root: Block,
    ) {
        this.rootScope = rootScope();
        this.error = null;
        this.rows = move(rows);
        this.inputs = inputs;
        this.captures = captures;
        this.result = result;
        this.root = root;
    }

    at<T>(run: Run<T, BodyPool>, position: uint32): Id<T> {
        return this.rows.pool.at(run, position);
    }
    operation(block: Block, position: uint32): OperationId {
        return this.rows.operation(block, position);
    }
    row(id: Id<OperationRow>): OperationRow {
        return this.rows.operations.at(id);
    }
    slot(id: Id<Slot>): Slot {
        return this.rows.slots.at(id);
    }
    place(id: Id<Place>): Place {
        return this.rows.places.at(id);
    }
    step(id: Id<Step>): Step {
        return this.rows.steps.at(id);
    }
    taken(id: Id<Taken>): Taken {
        return this.rows.taken.at(id);
    }
    member(id: Id<MemberField>): MemberField {
        return this.rows.members.at(id);
    }
    capture(id: Id<Capture>): Capture {
        return this.rows.captures.at(id);
    }
    element(id: Id<NamedElement>): NamedElement {
        return this.rows.elements.at(id);
    }
    slotCount(): uint32 {
        return this.rows.slots.count();
    }
    operationCount(): uint32 {
        return this.rows.operations.count();
    }
    scopeCount(): uint32 {
        return this.rows.scopes.count();
    }
    loopCount(): uint32 {
        return this.rows.loops.count();
    }
    placeCount(): uint32 {
        return this.rows.places.count();
    }
}

// Internal row access for readers shared with the builder before it has completed a Body.
export function bodyRows(body: Body | BodyRows): borrow<BodyRows, body> {
    if (is<Body>(body)) {
        return body.rows;
    }
    return body;
}
