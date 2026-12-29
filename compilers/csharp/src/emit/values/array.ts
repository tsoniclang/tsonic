import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import { zeroArray } from "./constant.js";
import { type ArrayBuild, ArrayFill } from "@core/operations/build";
import { sequenceType } from "../../layout/shape.js";
import { CollectionCall, DefaultValue, localLiteral, Member, Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { Assign } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { whole } from "../slots/operand.js";

export function array(shapes: Shapes, rows: Body, row: ArrayBuild | ArrayFill, routine: mut<Routine>): boolean {
    const type = sequenceType(shapes, row.type);
    if (type === null || !type.block) {
        return false;
    }
    const target = routine.slots[row.result.position].type;
    if (!target.listForm.isEmpty() && !is<ArrayFill>(row)) {
        let build = new CollectionCall(null, target.keyword, "Items");
        for (let i: uint32 = 0; i < row.elements.count; i += 1) {
            const item = whole(shapes, rows.taken(rows.at(row.elements, i)));
            if (item === null) {
                return false;
            }
            build.arguments.push(move(item));
        }
        routine.add(new Assign(row.result.position, move(build)));
        return true;
    }
    if (is<ArrayFill>(row)) {
        const zero = zeroArray(shapes, row.type);
        if (zero === null) {
            return false;
        }
        let fill = new Assign(row.result.position, move(zero));
        fill.install = true;
        routine.add(move(fill));
        return true;
    }
    const count = row.elements.count;
    if (count === 0) {
        let empty = new Assign(row.result.position, new DefaultValue());
        empty.install = true;
        routine.add(move(empty));
        return true;
    }
    let create = new CollectionCall(null, type.keyword, "Create");
    create.arguments.push(localLiteral(new Type("uint"), 0, count));
    let init = new Assign(row.result.position, move(create));
    init.install = true;
    routine.add(move(init));
    for (let i: uint32 = 0; i < row.elements.count; i += 1) {
        let value = whole(shapes, rows.taken(rows.at(row.elements, i)));
        if (value === null) {
            return false;
        }
        if (type.ownsElements() && is<Reference>(value)) {
            value.take = true;
        }
        let place = new Reference(row.result.position);
        let index = new Member("literal", null);
        index.index = i;
        index.inline = !type.inlineStorage.isEmpty();
        place.fields.push(index);
        routine.add(new Assign(move(place), move(value)));
    }
    return true;
}
