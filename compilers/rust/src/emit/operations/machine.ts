import type { Layout } from "../../layout/layout.js";
import type { Selection } from "@program/targets/selection/selection";
import { bodyExecutor } from "../../layout/driver.js";
import type { Slot } from "@core/storage/slot";
import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { Call } from "@core/operations/call";
import {
    Atomic,
    validMachineShape,
    validWord,
    cloneOf,
    Interior,
    interiorInspect,
    ListAction,
    MachineTarget,
    listAppendOwned,
    listPop,
} from "@core/operations/machine";

import type { OperationId } from "@core/operations/operation";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { placeText } from "../frame/link.js";
import type { Ending } from "../releases/ending.js";
import { optionalLoan } from "../adapters/conversion.js";
import { contentType, Forms } from "../types/typing.js";
import { lift } from "../values/union.js";
import { callerLoan, pointer } from "../../layout/loan.js";
import { pointerClass } from "../../layout/class.js";
import { Adapt, Address, type Expression } from "../../tree/expression.js";
import type { Run } from "../../tree/run.js";
import { Assign, Evaluate, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { MachineElement, Growth } from "../../tree/instruction.js";
import { Instruction } from "../../tree/expression.js";

function instruction(
    target: MachineTarget,
    inputs: Run<Expression>,
    element: MachineElement,
    place: string,
    growth: Growth | null,
): Instruction | null {
    if (!validMachineShape(target, element.carrier, inputs.count)) {
        return null;
    }
    const op = target.operation;
    if (is<Atomic>(op) && !validWord(op, element.kind, element.address)) {
        return null;
    }
    if ((cloneOf(op) === null) !== (growth === null)) {
        return null;
    }
    return new Instruction(op, inputs, element, place, growth);
}

function lower(
    program: Program,
    ending: Ending,
    target: MachineTarget,
    id: OperationId,
    inputs: Run<Expression>,
): Instruction | null {
    const layout: borrow<Layout> = ending.frame.layout;
    const selection: borrow<Selection> = layout.selection;
    const op = target.operation;
    const clone = cloneOf(op);
    let growth: Growth | null = null;
    if (clone !== null) {
        const body = selection.bodies.instance(clone);
        const instance = program.instance(clone);
        const contract = callerLoan(program, layout, instance.signature, instance.form.waits || instance.form.yields);
        growth = new Growth(
            layout.routines.at(clone),
            selection.failures.body(body),
            bodyExecutor(selection, body),
            contract,
        );
    }
    const carrier = program.types.carrier(target.type);
    const type =
        carrier === null
            ? is<ListAction>(op)
                ? program.types.argument(target.type, 0)
                : target.type
            : carrier.element;
    const policy: uint32 =
        layout.ends(type) && !layout.drops(program, type) ? (layout.releasing.throws(type) ? 2 : 1) : 0;
    // AppendOwned distinguishes the supplying array from a supplying list.
    // Other typed operations select their representation by element.
    let kind = program.types.kind(type);
    if (is<ListAction>(op) && listAppendOwned.same(op.action)) {
        const body: borrow<Body> = ending.code.body;
        const call = body.row(id).operation;
        if (!is<Call>(call)) {
            return null;
        }
        const source = body.taken(body.at(call.inputs, 2));
        if (!is<Id<Slot>>(source)) {
            return null;
        }
        kind = program.types.kind(body.slot(source).type);
    }
    const executor = policy !== 0 && layout.releaseExecutor(type) !== null;
    const element = new MachineElement(carrier, kind, pointerClass(program, type), policy, executor);
    const place = placeText(program, ending.code.body.row(id).origin);
    return instruction(target, inputs, element, place, growth);
}

export function machineCall(
    tree: mut<Tree>,
    ending: Ending,
    target: MachineTarget,
    id: OperationId,
    inputs: IdList<Expression>,
): Statement | null {
    const program: borrow<Program> = ending.program;
    const row = ending.code.body.row(id).operation;
    if (!is<Call>(row)) {
        return null;
    }
    const value = lower(program, ending, target, id, tree.expressions.run(inputs));
    if (value === null) {
        return null;
    }
    const result = tree.expressions.add(value);
    const slot = row.result;
    if (slot === null) {
        return new Evaluate(result);
    }
    const op = target.operation;
    if (is<Interior>(op) && interiorInspect.same(op.action)) {
        const output = ending.code.body.slot(slot);
        if (!pointer(program, output.type, output.content, ending.frame.layout)) {
            const forms = new Forms(program, ending.frame.layout);
            const represented = contentType(tree, forms, output.type, output.content, false);
            const read = tree.dereference(result);
            if (represented !== null && optionalLoan(tree, represented)) {
                const loan = tree.expressions.add(new Address(read, false, true));
                return new Assign(ending.frame.name(slot), tree.expressions.add(new Adapt(loan, "option-read")));
            }
            return new Assign(ending.frame.name(slot), read);
        }
    }
    if (is<ListAction>(op) && listPop.same(op.action)) {
        const element = program.types.argument(target.type, 0);
        const output = ending.code.body.slot(slot).type;
        const forms = new Forms(program, ending.frame.layout);
        return new Assign(ending.frame.name(slot), lift(tree, forms, element, output, result));
    }
    return new Assign(ending.frame.name(slot), result);
}
