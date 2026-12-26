import type { BodyRows } from "@core/bodies/body";
import { armTag, tagged } from "../../layout/union.js";
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { CallableConstant, TextConstant, AbsentConstant, AggregateConstant, type ConstantId, ScalarConstant } from "@core/storage/constant";
import { FieldStep, type Place } from "@core/storage/place";
import type { Program } from "@program/rows/program";
import { ownStruct } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import { TextLiteral, Aggregate, Literal, type Operand } from "../../tree/expression.js";
import { Type } from "../../tree/type.js";

export function constantOperand(program: Program, id: ConstantId): Operand | null {
    const row = program.rows.constants.at(id);
    if (is<CallableConstant>(row)) {
        const target = row.target;
        return is<Id<InstanceKey>>(target) ? new Literal(new Type("Binding"), 0, target.position) : null;
    }
    if (is<TextConstant>(row)) return new TextLiteral(id.position, row.value);
    if (is<AbsentConstant>(row)) return new Literal(new Type("byte"), 0, 0);
    if (is<ScalarConstant>(row)) {
        const type = plainType(row.value.kind);
        if (type === null) return null;
        return new Literal(type, row.value.bits.high, row.value.bits.low);
    }
    if (!is<AggregateConstant>(row) || program.rows.shared(row.type)) return null;
    let aggregate = new Aggregate(new Type(`T${row.type.position}`));
    if (tagged(program, row.type)) {
        const child = program.rows.constants.at(program.rows.pool.at(row.components, 0));
        if (!is<ScalarConstant>(child) && !is<AggregateConstant>(child) && !is<AbsentConstant>(child)) return null;
        aggregate.tag = armTag(program, child.type);
    } else if (!ownStruct(program, row.type)) return null;
    for (let i: uint32 = 0; i < row.components.count; i += 1) {
        const item = constantOperand(program, program.rows.pool.at(row.components, i));
        if (item === null) return null;
        aggregate.items.add(move(item));
    }
    return move(aggregate);
}

export function constantPlace(program: Program, rows: BodyRows, place: Place, root: ConstantId): Operand | null {
    let id = root;
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = rows.steps.at(rows.pool.at(place.steps, i));
        const value = program.rows.constants.at(id);
        if (!is<FieldStep>(step) || !is<AggregateConstant>(value) || !ownStruct(program, value.type)) return null;
        id = program.rows.pool.at(value.components, step.position);
    }
    return constantOperand(program, id);
}
