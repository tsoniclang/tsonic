import { aggregateType } from "../../layout/shape.js";
import type { OperationId } from "@core/operations/operation";
import { Install, Possible, Replace } from "@core/bodies/release";
import { Write } from "@core/operations/transfer";
import { construction } from "@program/reads/construction";
import type { Plan } from "../slots/plan.js";
import { whole } from "../slots/operand.js";
import type { Routine } from "../../tree/routine.js";
import { fieldAt, identity, ownStruct } from "../../layout/class.js";
import { type Shapes, separate } from "../../layout/size.js";
import { storage } from "../../layout/shape.js";
import { Type } from "../../tree/type.js";
import type { Program } from "@program/rows/program";
import { Begin } from "@core/operations/build";
import { Aggregate, Allocate, DefaultValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";

// Begin reserves the value. The following Write operations initialize fields in source order.
export function begin(shapes: Shapes, row: Begin): Assign {
    const program: borrow<Program> = shapes.program;
    if (identity(program, row.type)) {
        let assign = new Assign(row.result.position, new Allocate(new Type(aggregateType(shapes, row.type).keyword)));
        assign.install = true;
        return move(assign);
    }
    if (separate(shapes, row.type)) {
        let value = new Assign(row.result.position, new Aggregate(new Type(aggregateType(shapes, row.type).keyword)));
        value.install = true;
        return move(value);
    }
    let result = new Assign(row.result.position, new DefaultValue());
    result.install = storage(shapes, row.type);
    return move(result);
}

// Object initializers cannot carry selector changes, end calls or jumps.
// The shared proof has already established first stores and their order.
function plain(plan: Plan, id: OperationId): boolean {
    const starts = plan.code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const at = plan.code.at(starts, i);
        const answer = plan.code.answer(at);
        if (!is<Possible>(answer)) {
            continue;
        }
        if (plan.projection.changes(at).count() !== 0 || plan.code.exits(at).count !== 0) {
            return false;
        }
        const action = plan.code.route(answer.route).first;
        if (action === null) {
            continue;
        }
        if (!is<Replace>(plan.code.start(at).site)) {
            return false;
        }
        const store = plan.code.action(action);
        if (!is<Install>(store.work) || store.then !== null || plan.projection.changes(action).count() !== 0) {
            return false;
        }
    }
    return true;
}

// Only direct, plain CLR fields admit a single initializer. Complete still
// executes its own edge. Identities and address fields keep separate stores.
export function initialize(plan: Plan, id: OperationId, available: uint32, routine: mut<Routine>): uint32 {
    const op = plan.code.body.row(id).operation;
    if (!is<Begin>(op) || !ownStruct(plan.program, op.type) || identity(plan.program, op.type)) {
        return 0;
    }
    const type = routine.slots[op.result.position].type;
    if (type.storage() || type.separate || !plain(plan, id)) {
        return 0;
    }
    const group = construction(plan.program, plan.code, plan.outline, id);
    if (group === null || group.count() === 0 || group.count() >= available) {
        return 0;
    }
    let value = new Aggregate(type);
    for (let i: uint32 = 0; i < group.count(); i += 1) {
        const store = group.at(i);
        if (!plain(plan, store.operation) || !fieldAt(plan.program, op.type, store.field).content.owned()) {
            return 0;
        }
        const write = plan.code.body.row(store.operation).operation;
        if (!is<Write>(write)) {
            throw new Error("Construction store needs a Write");
        }
        const part = whole(plan.shapes, write.value);
        if (part === null) {
            return 0;
        }
        value.indices.push(store.field);
        value.items.push(move(part));
    }
    routine.add(new Assign(op.result.position, move(value)));
    return group.count();
}
