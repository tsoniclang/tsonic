import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { Body, BodyRows } from "../core/body.js";
import { ArrayBuild, ArrayFill, Begin, Capture, ClosureBuild, InterfaceBuild, Widen } from "../core/build.js";
import { Call } from "../core/call.js";
import { Arithmetic, Bound, Compare, Convert, Not, Test, Unary } from "../core/compute.js";
import type { Constant } from "../core/constant.js";
import { Await, Choose, Leave, ThrowExit, Yield } from "../core/control.js";
import { LoopMark, ScopeMark } from "../core/marks.js";
import { type Operation, OperationRow } from "../core/operation.js";
import { ArmStep, ElementStep, FieldStep, PayloadStep, type Place, type Step, type Taken, TargetStep } from "../core/place.js";
import { Slot } from "../core/slot.js";
import { Write } from "../core/transfer.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../platform/core.js";
import type { Types } from "../types/formation.js";
import { NumericConversion, NumericOperation } from "../types/operators.js";
import { place, test, widen } from "./normalize.js";
import type { Relocation } from "./relocate.js";
import type { Template } from "./template.js";

function step(map: Relocation, row: Step): Step {
    if (is<FieldStep>(row)) return new FieldStep(row.position, map.type(row.type));
    if (is<ElementStep>(row)) return new ElementStep(map.taken(row.index), map.type(row.type));
    if (is<ArmStep>(row)) return new ArmStep(map.type(row.type));
    if (is<TargetStep>(row)) return new TargetStep(map.type(row.type));
    return new PayloadStep(map.type(row.type));
}

function operation(types: Types, map: Relocation, op: Operation, rows: mut<BodyRows>): Operation {
    if (is<Write>(op)) return new Write(op.place, map.taken(op.value));
    if (is<Call>(op)) return new Call(op.result, map.target(op.target), op.inputs);
    if (is<Arithmetic>(op)) {
        const pair = new NumericOperation(op.operator, op.domain, op.policy);
        return new Arithmetic(op.result, pair, map.operand(op.left), map.operand(op.right), op.fails);
    }
    if (is<Unary>(op)) {
        const unary = new NumericOperation(op.operator, op.domain, op.policy);
        return new Unary(op.result, unary, map.operand(op.operand), op.fails);
    }
    if (is<Compare>(op)) return new Compare(op.result, op.relation, op.subject, map.operand(op.left), map.operand(op.right));
    if (is<Not>(op)) return new Not(op.result, map.operand(op.operand));
    if (is<Convert>(op)) {
        const conversion = new NumericConversion(op.from, op.to, op.policy);
        return new Convert(op.result, conversion, map.operand(op.operand), op.fails);
    }
    if (is<Bound>(op)) {
        // checks has rejected any invalid constant pair.
        const known = is<Id<Constant>>(op.index) && is<Id<Constant>>(op.length);
        return new Bound(map.operand(op.index), map.operand(op.length), op.fails && !known);
    }
    if (is<Test>(op)) return test(types, map, op, rows.pool);
    if (is<Begin>(op)) return new Begin(op.result, map.type(op.type));
    if (is<ArrayBuild>(op)) return new ArrayBuild(op.result, map.type(op.type), op.elements);
    if (is<ArrayFill>(op)) return new ArrayFill(op.result, map.type(op.type));
    if (is<Widen>(op)) return widen(map, op, rows);
    if (is<ClosureBuild>(op) || is<InterfaceBuild>(op)) throw new Error("Missing closure or interface delivery");
    if (is<Choose>(op)) return new Choose(map.operand(op.test), op.yes, op.no);
    if (is<Leave>(op)) {
        const exit = op.exit;
        if (is<ThrowExit>(exit)) return new Leave(new ThrowExit(map.taken(exit.error)));
    }
    if (is<Await>(op)) return new Await(op.result, map.taken(op.task));
    if (is<Yield>(op)) return new Yield(map.taken(op.value));
    return op;
}

// Preserve every local id, including references from nested blocks. Verify will recompute exits and releases.
export function substitute(types: Types, template: Template, map: Relocation, constants: Arena<Constant>,
    output: mut<Arena<Constant>>): Body {
    const body: borrow<Body> = template.code.body;
    const rows: borrow<BodyRows> = body.rows;
    let result = new BodyRows();
    result.pool = rows.pool.copy();
    for (let i: uint32 = 0; i < template.constants.count; i += 1) {
        output.add(map.value(types, constants.at(new Id<Constant>(template.constants.first + i))));
    }
    for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
        const slot = rows.slots.at(new Id<Slot>(i));
        result.slots.add(new Slot(slot.role, map.type(slot.type), slot.content, slot.name, slot.scope));
    }
    for (let i: uint32 = 0; i < rows.steps.count(); i += 1) result.steps.add(step(map, rows.steps.at(new Id<Step>(i))));
    for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
        const projected = place(map, rows.places.at(new Id<Place>(i)), result);
        result.places.add(projected);
    }
    for (let i: uint32 = 0; i < rows.taken.count(); i += 1) result.taken.add(map.taken(rows.taken.at(new Id<Taken>(i))));
    for (let i: uint32 = 0; i < rows.captures.count(); i += 1) {
        const capture = rows.captures.at(new Id<Capture>(i));
        result.captures.add(new Capture(map.taken(capture.value), capture.source));
    }
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const row = rows.operations.at(new Id<OperationRow>(i));
        const closed = operation(types, map, row.operation, result);
        result.operations.add(new OperationRow(row.origin, closed));
    }
    for (let i: uint32 = 0; i < rows.scopes.count(); i += 1) result.scopes.add(new ScopeMark());
    for (let i: uint32 = 0; i < rows.loops.count(); i += 1) result.loops.add(new LoopMark());
    return new Body(move(result), body.inputs, body.captures, body.result, body.root);
}
