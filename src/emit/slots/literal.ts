import type { Operation } from "@core/operations/operation";
import type { TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Begin, Complete } from "@core/operations/build";
import { Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import { type Place, FieldStep } from "@core/storage/place";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { fieldName, identity, structPath } from "../../layout/class.js";
import { Variable, type Expression, Initializer, ObjectValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "./operand.js";

export class Literal {
    readonly statement: Assign;
    readonly last: uint32;

    constructor(statement: Assign, last: uint32) {
        this.statement = statement;
        this.last = last;
    }
}

// Verified temporaries have a run of field writes followed by Complete.
// Preserve source order even for records whose field layout is sorted.
export function literal(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, start: Block): Literal | null {
    const begin: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(start, 0)).operation;
    if (!is<Begin>(begin)) return null;
    const fields = program.rows.fieldsOf(begin.type);
    if (fields === null || fields.count + 2 > start.count) return null;
    let values = new IdList<Initializer>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const write: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(start, i + 1)).operation;
        if (!is<Write>(write)) return null;
        const path: borrow<Place> = code.body.rows.places.at(write.place);
        const root = path.root;
        if (path.steps.count !== 1 || !is<Id<Slot>>(root) || !root.same(begin.result)) return null;
        const field = code.body.rows.steps.at(code.body.rows.pool.at(path.steps, 0));
        if (!is<FieldStep>(field)) return null;
        const value = taken(tree, frame, program, write.value);
        if (value === null) return null;
        values.append(tree.initializers.add(new Initializer(fieldName(program, frame.layout.fields, begin.type, field.position), value)));
    }
    const last = fields.count + 1;
    const end: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(start, last)).operation;
    if (!is<Complete>(end) || !end.object.same(begin.result)) return null;
    const parts = tree.initializers.run(values);
    const value = tree.expressions.add(new ObjectValue(structPath(begin.type), parts, identity(program, begin.type)));
    return new Literal(new Assign(frame.name(begin.result), value), last);
}

export function assembled(tree: mut<Tree>, frame: Frame, program: Program, type: TypeId): Id<Expression> {
    let values = new IdList<Initializer>();
    for (let i: uint32 = 0; i < frame.fields; i += 1) {
        const field = fieldName(program, frame.layout.fields, type, i);
        const value = tree.expressions.add(new Variable(frame.field(i)));
        values.append(tree.initializers.add(new Initializer(field, value)));
    }
    const parts = tree.initializers.run(values);
    return tree.expressions.add(new ObjectValue(structPath(type), parts, identity(program, type)));
}
