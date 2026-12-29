import type { Shapes } from "../../layout/size.js";
import { indexedMethod } from "../../selection/machine.js";
import { loan } from "../../layout/loan.js";
import { optionalTags } from "../values/union.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import type { Call } from "@core/operations/call";
import { type Bound, through } from "@core/operations/compute";
import type { Split } from "@core/operations/split";
import type { Slot } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import {
    ListAction,
    type SliceAction,
    listAppend,
    listAppendOwned,
    listPop,
    listPush,
    listInsert,
    listRemove,
    Resize,
} from "@core/operations/machine";
import { sequenceType, storage, movableOnly } from "../../layout/shape.js";
import { armTag, absence } from "../../layout/union.js";
import { DefaultValue, CollectionCall, localLiteral, OptionalElement, Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { Assign } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import type { Plan } from "../slots/plan.js";
import { emitValue } from "../slots/placement.js";
import type { OperationId } from "@core/operations/operation";
import { operand, whole } from "../slots/operand.js";

export function listCall(shapes: Shapes, rows: Body, row: Call, op: ListAction | SliceAction): Assign | null {
    const program: borrow<Program> = shapes.program;
    const action = is<ListAction>(op) ? op.action : null;
    const source = rows.taken(rows.at(row.inputs, 0));
    if (!is<Id<Slot>>(source)) {
        return null;
    }
    const type = sequenceType(shapes, rows.slot(source).type);
    if (type === null) {
        return null;
    }
    if (
        type.policy !== null &&
        ((is<Resize>(action) && action.clone === null) || (action !== null && listAppend.same(action))) &&
        movableOnly(shapes, program.types.argument(rows.slot(source).type, 0))
    ) {
        return null;
    }
    if (action !== null && listPop.same(action)) {
        const slot = row.result;
        if (slot === null) {
            return new Assign(null, new CollectionCall(source.position, "", "DiscardLast"));
        }
        const element = program.types.argument(rows.slot(source).type, 0);
        if (absence(program, rows.slot(slot).type)) {
            return new Assign(slot.position, new DefaultValue());
        }
        const result = new Type(`T${rows.slot(slot).type.position}`);
        let read = new OptionalElement(source.position, null, result, armTag(program, element));
        read.tags = optionalTags(program, element);
        let pop = new Assign(slot.position, move(read));
        pop.install = storage(shapes, rows.slot(slot).type);
        return move(pop);
    }
    const result = row.result;
    const discarded = result === null && action !== null && listRemove.same(action);
    const seed = is<Resize>(action) ? rows.taken(rows.at(row.inputs, 2)) : null;
    const borrowed =
        seed !== null && is<Id<Slot>>(seed) && loan(program, rows.slot(seed).type, rows.slot(seed).content.read());
    const clone = is<Resize>(action) ? action.clone : null;
    const temporary = borrowed && clone === null;
    let call = new CollectionCall(source.position, "", temporary ? "ResizeOwned" : discarded ? "DiscardAt" : "");
    if (!temporary && !discarded) {
        call.indexed = indexedMethod(op);
    }
    if (clone !== null) {
        call.cloneInput = type.viewItem;
    }
    for (let i: uint32 = 1; i < row.inputs.count; i += 1) {
        let value = whole(shapes, rows.taken(rows.at(row.inputs, i)));
        if (value === null) {
            return null;
        }
        if (temporary && i === 2 && is<Reference>(value)) {
            value.materialize = program.types.argument(rows.slot(source).type, 0).position;
        }
        const takes =
            type.ownsElements() &&
            ((i === 1 && action !== null && listPush.same(action)) ||
                (i === 2 && action !== null && listInsert.same(action)));
        if ((takes || (i === 2 && action !== null && listAppendOwned.same(action))) && is<Reference>(value)) {
            value.take = true;
        }
        call.arguments.push(move(value));
    }
    let assign = new Assign(result === null ? null : result.position, move(call));
    assign.install = !discarded && type.ownsElements() && action !== null && listRemove.same(action);
    return move(assign);
}

export function bound(shapes: Shapes, rows: Body, row: Bound): Assign | null {
    const index = operand(shapes, rows, row.index);
    const size = operand(shapes, rows, row.length);
    if (index === null || size === null) {
        return null;
    }
    let check = new CollectionCall(null, "Bounds", row.comparison.same(through) ? "Through" : "Below");
    check.arguments.push(move(index));
    check.arguments.push(move(size));
    return new Assign(null, move(check));
}

export function split(plan: Plan, id: OperationId, row: Split, routine: mut<Routine>): boolean {
    const left = operand(plan.shapes, plan.code.body, row.at);
    const right = operand(plan.shapes, plan.code.body, row.at);
    if (left === null || right === null) {
        return false;
    }
    let first = new CollectionCall(row.source.position, "", row.fails ? "Part" : "Window");
    first.arguments.push(localLiteral(new Type("uint"), 0, 0));
    first.arguments.push(move(left));
    let second = new CollectionCall(row.source.position, "", "Window");
    second.arguments.push(move(right));
    emitValue(plan, id, routine, new Assign(row.first.position, move(first)));
    routine.add(new Assign(row.second.position, move(second)));
    return true;
}
