import { BoxOption } from "../../tree/choices.js";
import type { Facts } from "@program/targets/selection/facts";
import type { Source } from "../frame/source.js";
import { routineSubject } from "@program/targets/parameters/subject";
import type { InstanceKey } from "@core/storage/key";
import type { Id } from "@base/identity/id";
import { parameter } from "../types/generic.js";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";
import { rowAt } from "@platform/list";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { Growth, MachineElement } from "../../tree/instruction.js";
import { Adapt, type Expression, Field, Instruction, Load } from "../../tree/expression.js";
import type { Run } from "../../tree/run.js";
import {
    Atomic,
    ErrorAction,
    ListAction,
    MachineTarget,
    cloneOf,
    errorNativeError,
    listAppendOwned,
    listPop,
    projection,
    validMachineShape,
    validWord,
} from "@core/operations/machine";
import { pointerClass } from "../../layout/class.js";
import { kindUnion } from "@types/domains/domains";

function instruction(
    target: MachineTarget,
    inputs: Run<Expression>,
    element: MachineElement,
    growth: Growth | null,
): Instruction | null {
    if (!validMachineShape(target, element.carrier, inputs.count)) {
        return null;
    }
    const op = target.operation;
    if (is<Atomic>(op) && element.word === null && !validWord(op, element.kind, element.address)) {
        return null;
    }
    if ((cloneOf(op) === null) !== (growth === null)) {
        return null;
    }
    return new Instruction(op, inputs, element, growth);
}

// The library takes its own error object, without the guard of its release.
function resourceContent(frame: mut<Frame>, values: IdList<Expression>): Run<Expression> {
    let content = new IdList<Expression>();
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        content.append(frame.expression(new Field(values.at(i), "0")));
    }
    return frame.tree.expressions.run(content);
}

export function machineCall(
    frame: mut<Frame>,
    page: Source,
    target: MachineTarget,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
): ExpressionId | null {
    const layout: borrow<Layout> = page.layout;
    const selection: borrow<Facts> = layout.selection.facts;
    const program: borrow<Program> = page.program;
    const op = target.operation;
    const clone = cloneOf(op);
    let growth: Growth | null = null;
    if (clone !== null) {
        const body = selection.bodies.instance(clone);
        growth = new Growth(
            layout.routines.at(clone),
            selection.failures.body(body),
            selection.needsExecutor(body),
            null,
        );
    }
    const carrier = program.types.carrier(target.type);
    const type =
        carrier === null
            ? is<ListAction>(op)
                ? program.types.argument(target.type, 0)
                : target.type
            : carrier.element;
    const operation = layout.families.elementOperation(page.body, type);
    // AppendOwned distinguishes the supplying array from a supplying list.
    // Other typed operations select their representation by element.
    let kind = program.types.kind(type);
    if (is<ListAction>(op) && listAppendOwned.same(op.action)) {
        const source = rowAt(call.inputs, 2);
        kind = program.types.kind(page.body.expression(source.expression).type);
    }
    let word: string | null = null;
    if (is<Atomic>(op) && program.types.open(type)) {
        const id = page.body.id;
        const parent = is<Id<InstanceKey>>(id) ? id : program.closure(id).owner;
        const slot = layout.families.binder(program, parent, type);
        if (
            slot === null ||
            layout.families.bounds.wordBound(layout.families.groups().instance(parent), slot) === null
        ) {
            return null;
        }
        const actual = routineSubject(program, layout.selection, parent).actual(program, slot);
        if (!validWord(op, program.types.kind(actual), pointerClass(program, actual))) {
            return null;
        }
        word = parameter(slot).name;
    }
    const element = new MachineElement(carrier, kind, pointerClass(program, type), operation, word);
    const inputs =
        is<ErrorAction>(op) && errorNativeError.same(op.action)
            ? resourceContent(frame, values)
            : frame.tree.expressions.run(values);
    const native = instruction(target, inputs, element, growth);
    if (native === null || (native.premise !== null && !call.target.acknowledged)) {
        return null;
    }
    if (native.premise !== null) {
        frame.tree.moduleBoundary = true;
    }
    const result = frame.expression(native);
    const lent = projection(target);
    if (lent !== null && lent.read() && kind.same(kindUnion)) {
        // The result refers to the stored union. Its user makes the loan of the arms from that place.
        return frame.expression(new Load(result, true));
    }
    // A list stores its items plainly. An optional value of the same type keeps a boxed one.
    return is<ListAction>(op) && listPop.same(op.action) && layout.boxes.has(type)
        ? frame.expression(new Adapt(result, new BoxOption()))
        : result;
}
