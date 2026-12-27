import { identity } from "../../layout/class.js";
import type { ClassLayout } from "@core/storage/layout";
import { attrAlign } from "@program/rows/attributes";
import { type Shapes, largePayload, separate } from "../../layout/size.js";
import { storage } from "../../layout/shape.js";
import { Type } from "../../tree/type.js";
import type { Program } from "@program/rows/program";
import type { Begin } from "@core/operations/build";
import { Aggregate, Allocate, DefaultValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";

// Begin reserves the value. The following Write operations initialize fields in source order.
export function begin(shapes: Shapes, row: Begin): Assign {
    const program: borrow<Program> = shapes.program;
    if (identity(program, row.type)) {
        const subject: borrow<ClassLayout | null> = program.classLayout(row.type);
        const marker = subject === null ? null : program.attributes.find(subject.origin, attrAlign);
        const alignment: uint32 = marker === null ? 1 : program.attributes.alignment(marker);
        let payload = new Type(`T${row.type.position}`);
        payload.separate = largePayload(shapes, row.type);
        let assign = new Assign(row.result.position, new Allocate(payload, alignment));
        assign.install = true;
        return move(assign);
    }
    if (separate(shapes, row.type)) {
        let value = new Assign(row.result.position, new Aggregate(new Type(`T${row.type.position}`)));
        value.install = true;
        return move(value);
    }
    let result = new Assign(row.result.position, new DefaultValue());
    result.install = storage(shapes, row.type);
    return move(result);
}
