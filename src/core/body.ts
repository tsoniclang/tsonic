import { Arena } from "../base/arena.js";
import type { IdList } from "../base/id-list.js";
import { type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { Block } from "./block.js";
import type { Capture } from "./build.js";
import type { LoopMark, ScopeMark } from "./marks.js";
import type { OperationId, OperationRow } from "./operation.js";
import type { NamedElement } from "./parts.js";
import type { MemberField, Place, Step, Taken } from "./place.js";
import { Pool } from "./pool.js";
import { Run } from "./run.js";
import type { Slot } from "./slot.js";
import type { PassingMode, TypeId } from "../types/type-rows.js";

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
    pool: Pool;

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
        this.pool = new Pool();
    }

    block(this: mut<BodyRows>, operations: IdList<OperationRow>): Block {
        const run = this.pool.run(operations);
        return new Block(run.first, run.count);
    }

    operation(block: Block, position: uint32): OperationId {
        return this.pool.at(new Run<OperationRow>(block.first, block.count), position);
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
    // Only verify still adds rows: the places that its releases name.
    rows: BodyRows;
    readonly inputs: Run<Slot>;
    readonly captures: Run<Slot>;
    readonly result: Result | null;
    readonly root: Block;

    constructor(rows: owned<BodyRows>, inputs: Run<Slot>, captures: Run<Slot>, result: Result | null, root: Block) {
        this.rows = move(rows);
        this.inputs = inputs;
        this.captures = captures;
        this.result = result;
        this.root = root;
    }
}
