import type { Facts } from "@program/targets/selection/facts";
import type { Source } from "../frame/source.js";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";
import { rowAt } from "@platform/list";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { eventAt } from "../frame/events.js";
import { placeText } from "../frame/link.js";
import { Growth, MachineElement } from "../../tree/instruction.js";
import { Adapt, type Expression, Field, Instruction, Load } from "../../tree/expression.js";
import type { Run } from "../../tree/run.js";
import {
    Atomic,
    ErrorAction,
    Interior,
    ListAction,
    MachineTarget,
    ReplaceValue,
    Resize,
    cloneOf,
    errorNativeError,
    interiorEnclose,
    listAppendOwned,
    listInsert,
    listPop,
    listPush,
    projection,
    storagePut,
    validMachineShape,
    validWord,
    Storage,
} from "@core/operations/machine";
import { pointerClass } from "../../layout/class.js";
import { kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Types } from "@types/formation/formation";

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
    const policy: uint32 =
        layout.ends(type) && !layout.drops(program, type) ? (layout.releasing.throws(type) ? 2 : 1) : 0;
    // AppendOwned distinguishes the supplying array from a supplying list.
    // Other typed operations select their representation by element.
    let kind = program.types.kind(type);
    if (is<ListAction>(op) && listAppendOwned.same(op.action)) {
        const source = rowAt(call.inputs, 2);
        kind = program.types.kind(page.body.expression(source.expression).type);
    }
    const executor = policy !== 0 && layout.releaseExecutor(type) !== null;
    const element = new MachineElement(carrier, kind, pointerClass(program, type), policy, executor);
    const place = placeText(program, eventAt(page.body, call.invoke).site);
    const inputs =
        is<ErrorAction>(op) && errorNativeError.same(op.action)
            ? resourceContent(frame, values)
            : frame.tree.expressions.run(values);
    const native = instruction(target, inputs, element, place, growth);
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
        ? frame.expression(new Adapt(result, "option-block"))
        : result;
}

// The type of the storage that a built-in operation fills with its input `index`.
// An arm of a union takes the form of this type on its way in.
export function storedInput(types: Types, target: MachineTarget, index: uint32): TypeId | null {
    const operation = target.operation;
    if (is<ReplaceValue>(operation)) {
        return index === 1 ? target.type : null;
    }
    if (is<ListAction>(operation)) {
        const action = operation.action;
        const at: uint32 = is<Resize>(action) || listInsert.same(action) ? 2 : listPush.same(action) ? 1 : 0;
        return at !== 0 && index === at ? types.argument(target.type, 0) : null;
    }
    const put = is<Storage>(operation) && storagePut.same(operation.action) && index === 2;
    const enclose = is<Interior>(operation) && interiorEnclose.same(operation.action) && index === 0;
    if (!put && !enclose) {
        return null;
    }
    const carrier = types.carrier(target.type);
    return carrier === null ? target.type : carrier.element;
}
