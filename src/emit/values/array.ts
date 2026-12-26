import type { BodyRows } from "@core/bodies/body";
import { zeroArray } from "./constant.js";
import { type ArrayBuild, ArrayFill } from "@core/operations/build";
import type { Program } from "@program/rows/program";
import { sequenceType } from "../../layout/shape.js";
import { CollectionCall, DefaultValue, Literal, Member, Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { Assign } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { whole } from "../slots/operand.js";

export function array(program: Program, rows: BodyRows, row: ArrayBuild | ArrayFill, routine: mut<Routine>): boolean {
    const type = sequenceType(program, row.type);
    if (type === null || !type.block) return false;
    if (is<ArrayFill>(row)) {
        const zero = zeroArray(program, row.type);
        if (zero === null) return false;
        let fill = new Assign(row.result.position, move(zero));
        fill.install = true;
        routine.statements.add(move(fill));
        return true;
    }
    const count = row.elements.count;
    if (count === 0) {
        let empty = new Assign(row.result.position, new DefaultValue());
        empty.install = true;
        routine.statements.add(move(empty));
        return true;
    }
    let create = new CollectionCall(null, type.keyword, "Create");
    create.arguments.add(new Literal(new Type("uint"), 0, count));
    let init = new Assign(row.result.position, move(create));
    init.install = true;
    routine.statements.add(move(init));
    for (let i: uint32 = 0; i < row.elements.count; i += 1) {
        let value = whole(program, rows.taken.at(rows.pool.at(row.elements, i)));
        if (value === null) return false;
        if (type.ownsElements() && is<Reference>(value)) value.take = true;
        let place = new Reference(row.result.position);
        let index = new Member("literal", null);
        index.index = i;
        place.fields.add(index);
        routine.statements.add(new Assign(move(place), move(value)));
    }
    return true;
}
