import type { ActionKind } from "./action-kinds.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { type TypeId } from "../types/type-rows.js";
import { Error, type borrow, type comptime, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../platform/core.js";

export class Action implements ImplicitlyCopyable {
    readonly kind: ActionKind;
    readonly type: TypeId;
    readonly position: uint32;

    constructor(kind: ActionKind, type: TypeId, position: uint32) {
        this.kind = kind;
        this.type = type;
        this.position = position;
    }
}

// The common header stays small. Only operations with a payload reserve a
// row in one of these typed columns. A projection borrows the stored row.
export class Column<Value, First extends comptime<uint32>, Last extends comptime<uint32>> {
    private rows: List<Value> | null;

    constructor() { this.rows = null; }

    accepts(kind: ActionKind): boolean { return kind.inRange(First, Last); }

    prepare(this: mut<Column<Value, First, Last>>, kind: owned<ActionKind>): mut<List<Value>> {
        if (!this.accepts(kind)) throw new Error("Wrong operation family");
        if (this.rows === null) this.rows = createList<Value>();
        return this.rows;
    }

    get(action: owned<Action>): borrow<Value> {
        if (this.rows === null || !this.accepts(action.kind)) throw new Error("Wrong operation projection");
        return rowAt(this.rows, action.position);
    }

    edit(this: mut<Column<Value, First, Last>>, action: owned<Action>): mut<Value> {
        if (this.rows === null || !this.accepts(action.kind)) throw new Error("Wrong operation edit");
        return editRow(this.rows, action.position);
    }

    takeLast(this: mut<Column<Value, First, Last>>): Value {
        if (this.rows === null) throw new Error("Missing operation column");
        return popRow(this.rows);
    }
}

export function record<Value>(rows: mut<List<Value>>, history: mut<List<ActionKind>>, kind: ActionKind,
    type: TypeId, value: owned<Value>): Action {
    const position = rowCount(rows);
    appendRow(rows, move(value));
    appendRow(history, kind);
    return new Action(kind, type, position);
}
