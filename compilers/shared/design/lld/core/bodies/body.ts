/** [lld]
 * Owns: `BodyRows`, which lowering fills, and `Body`, which owns them afterwards
 * Excludes: facts found by verify
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import { Arena } from "../../base/identity/arena.js";
import type { IdList } from "../../base/identity/list.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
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
        design();
    }

    block(this: mut<BodyRows>, operations: IdList<OperationRow>): Block {
        design();
    }

    operation(block: Block, position: uint32): OperationId {
        design();
    }
}

export class Result implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(type: TypeId, content: PassingMode) {
        design();
    }
}

export class Body {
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
        design();
    }

    at<T>(run: Run<T, BodyPool>, position: uint32): Id<T> {
        design();
    }
    operation(block: Block, position: uint32): OperationId {
        design();
    }
    row(id: Id<OperationRow>): OperationRow {
        design();
    }
    slot(id: Id<Slot>): Slot {
        design();
    }
    place(id: Id<Place>): Place {
        design();
    }
    step(id: Id<Step>): Step {
        design();
    }
    taken(id: Id<Taken>): Taken {
        design();
    }
    member(id: Id<MemberField>): MemberField {
        design();
    }
    capture(id: Id<Capture>): Capture {
        design();
    }
    element(id: Id<NamedElement>): NamedElement {
        design();
    }
    slotCount(): uint32 {
        design();
    }
    operationCount(): uint32 {
        design();
    }
    scopeCount(): uint32 {
        design();
    }
    loopCount(): uint32 {
        design();
    }
    placeCount(): uint32 {
        design();
    }
}

export function bodyRows(body: Body | BodyRows): borrow<BodyRows, body> {
    design();
}
