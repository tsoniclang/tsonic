import { IdList } from "@base/identity/list";
import { type Call, type Target, externalOfTarget, ValueTarget } from "@core/operations/call";
import type { ExternalId } from "@core/storage/key";
import type { OperationId } from "@core/operations/operation";
import { devicePlace, noted } from "./checks.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { encodedField } from "../../selection/native.js";
import { kindCallable } from "@types/domains/domains";
import { CountName, type Type } from "../../tree/type.js";
import { type Expression, Member } from "../../tree/expression.js";
import { type ExpressionId, invoke, member, reference, truth } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { converted, nativeCallee } from "./foreign.js";
import { combine } from "./combine.js";
import { valueType } from "../types/typing.js";
import { captureName, nameOnly } from "../types/environment.js";
import { fixedForm } from "../types/fixed.js";
import { finish, input, taken } from "../slots/operand.js";
import type { Variables } from "../slots/variable.js";

export function deviceChoice(link: Link, id: OperationId): boolean | null {
    const index = link.gpu.device;
    if (index === null) {
        return null;
    }
    const choice = rowAt(link.program.kernels.devices, index).checks.choice(id);
    return choice === null ? null : link.gpu.answer(link.program, choice.name) === choice.positive;
}

function shared(
    frame: mut<Frame>,
    source: Source,
    target: ExternalId,
    object: ExpressionId,
    site: uint32,
): ExpressionId {
    const actuals = source.program.external(target).application.actuals;
    const type = source.program.at(actuals, 0);
    const size = source.program.types.size(source.program.at(actuals, 1));
    if (size === null) {
        throw new Error("A shared allocation without its static extent");
    }
    let parameters = new IdList<Type>();
    parameters.append(valueType(frame.link, type));
    parameters.append(frame.link.plain(new CountName(size)));
    parameters.append(frame.link.plain(new CountName(site)));
    const types = frame.link.tree.types.run(parameters);
    const name = frame.link.names.functions.at(target).name;
    return frame.link.tree.expressions.add(new Member(object, name, types));
}

function native(frame: mut<Frame>, source: Source, id: OperationId, call: Call, target: ExternalId): ExpressionId {
    const index = frame.link.gpu.device;
    const external = source.program.external(target);
    const effect = external.rules.effects.device;
    if (effect === null || index === null) {
        throw new Error("A host operation in device code");
    }
    const role = effect.role ?? "";
    const origin = source.code.body.row(id).origin;
    if (role === "has" || role === "fail") {
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            input(frame, source, call, i);
        }
        const literal = rowAt(source.program.kernels.devices, index).checks.literal(id);
        if (literal === null) {
            throw new Error("A device operation without its literal");
        }
        if (role === "fail") {
            return noted(frame.link, origin, 3, literal);
        }
        const answer = frame.link.gpu.answer(source.program, literal);
        return truth(frame.link.tree, answer);
    }
    const object = external.signature.receiver ? input(frame, source, call, 0) : null;
    let callee: ExpressionId;
    if (role === "shared" && object !== null) {
        const method = rowAt(source.program.kernels.devices, index).methodSite;
        const site = frame.link.gpu.allocation(method, origin);
        callee = shared(frame, source, target, object, site);
    } else {
        callee = nativeCallee(frame.link, target, object);
    }
    let inputs = new IdList<Expression>();
    const signature = external.signature.inputs;
    for (let i: uint32 = external.signature.receiver ? 1 : 0; i < call.inputs.count; i += 1) {
        const value = input(frame, source, call, i);
        const type = source.program.input(source.program.at(signature, i)).type;
        if (source.program.types.kind(type).same(kindCallable)) {
            inputs.append(combine(frame, source, target, i, value));
            continue;
        }
        const field = encodedField(source.program, type);
        const row = frame.link.names.functions.at(target);
        const conversion = frame.link.names.functions.conversion(row, i);
        inputs.append(
            field === null ? converted(frame.link, conversion, value, type) : member(frame.link.tree, value, field),
        );
    }
    if (effect.place) {
        inputs.append(devicePlace(frame.link, origin, ""));
    }
    return invoke(frame.link.tree, callee, inputs);
}

// A verified edge is a direct call, also when the source called a function value.
function selected(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    call: Call,
    target: Target,
    index: uint32,
    placed: boolean,
): ExpressionId {
    const instance = rowAt(source.program.kernels.devices, index);
    const child = instance.calls.lookup(id.position, 0);
    if (child === null) {
        throw new Error("A missing device edge");
    }
    const binding = frame.link.deviceRoutine(child);
    const callee = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    inputs.append(frame.link.gpu.at());
    if (is<ValueTarget>(target)) {
        const value = nameOnly(source, target) ? null : taken(frame, source, target.callee);
        const body = rowAt(source.program.kernels.devices, child).body;
        const count = source.layout.bodies.code(source.program, body).body.captures.count;
        const fixed = instance.functions.lookup(id.position, 0);
        if (fixed === null) {
            throw new Error("A device call without a fixed function");
        }
        if (count !== 0) {
            if (value === null) {
                throw new Error("A device call without its closure environment");
            }
            const form = fixedForm(frame.link, fixed);
            const object = count === 1 ? value : frame.keep(value, form);
            for (let i: uint32 = 0; i < count; i += 1) {
                inputs.append(member(frame.link.tree, object, captureName(i)));
            }
        }
    }
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        inputs.append(input(frame, source, call, i));
    }
    if (placed) {
        inputs.append(devicePlace(frame.link, source.code.body.row(id).origin, ""));
    }
    return invoke(frame.link.tree, callee, inputs);
}

export function deviceCall(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    id: OperationId,
    call: Call,
    chosen: Target,
): void {
    const index = frame.link.gpu.device;
    if (index === null) {
        throw new Error("A device call without an instance");
    }
    const target = externalOfTarget(chosen);
    let value: ExpressionId;
    if (target === null) {
        value = selected(frame, source, id, call, chosen, index, false);
    } else {
        const external = source.program.external(target);
        const effect = external.rules.effects.device;
        if (external.deviceBody === null) {
            value = native(frame, source, id, call, target);
        } else {
            if (effect === null) {
                throw new Error("A device method without its device declaration");
            }
            value = selected(frame, source, id, call, chosen, index, effect.place);
        }
    }
    finish(frame, source, variables, id, value);
}
