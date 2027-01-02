import { loopParameter, frameArgument } from "../frame/arguments.js";
import { type ExpressionId, invoke1, invoke2, reference } from "../frame/expression.js";
import { IdList } from "@base/identity/list";
import type { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import { routineSubject } from "@program/targets/parameters/subject";
import type { TypeId } from "@types/rows/type-rows";
import { forwarded } from "../../layout/step-input.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeEnd, runtimeFailure, runtimeRaised } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicNever } from "../../tree/intrinsic.js";
import {
    conventionOwn,
    MethodType,
    NamedArgument,
    Outcome,
    type Parameter,
    SignatureInput,
    type Type,
    TypeParameter,
} from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import { declaredType } from "../types/typing.js";

export function stepRelease(number: uint32): string {
    return concat("release_", decimal(number));
}

// Keep the input type in the declaration's vocabulary. A compile-time parameter has no runtime storage.
export function bindStep(link: mut<Link>, id: InstanceId): void {
    const input = link.names.families.stepInputs.at(id);
    const variables = link.variables;
    if (input === null || variables === null) {
        return;
    }
    let parameters = new IdList<TypeParameter>();
    for (let i: uint32 = 0; i < variables.count; i += 1) {
        parameters.append(link.tree.typeParameters.item(variables, i));
    }
    let error: Id<Type> | null = null;
    if (link.names.families.stepError(id)) {
        const name = link.tree.bindings.add(new Binding("E"));
        const bound = link.runtimeType(runtimeRaised);
        parameters.append(link.tree.typeParameters.add(new TypeParameter(name, bound, null)));
        error = link.plain(name);
        link.stepError = error;
    } else if (link.layout.releasing.throws(input.type)) {
        error = link.runtimeType(runtimeFailure);
    }
    const value = declaredType(link, input.declared, input.type);
    const receiver = new SignatureInput(conventionOwn, value);
    let argumentsOfStep = new IdList<Parameter>();
    if (link.layout.releaseLooped(input.type)) {
        loopParameter(link, argumentsOfStep);
    }
    const signature = link.tree.parameters.run(argumentsOfStep);
    const form = link.plain(new MethodType(receiver, signature, new Outcome(null, error), true));
    const step = link.tree.bindings.add(new Binding("step"));
    parameters.append(link.tree.typeParameters.add(new TypeParameter(step, form, null)));
    link.stepBinding = step;
    link.variables = link.tree.typeParameters.run(parameters);
}

// Equal closed types alone do not identify a parameter. Match the declared input too.
function stepBinding(link: Link, source: TypeId | null, type: TypeId): Id<Binding> | null {
    const id = link.genericRoutine;
    if (id === null || source === null || link.stepBinding === null) {
        return null;
    }
    const input = link.names.families.stepInputs.at(id);
    return input !== null && input.type.same(type) && input.declared.same(source) ? link.stepBinding : null;
}

export function stepCall(
    link: mut<Link>,
    source: TypeId | null,
    type: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
): ExpressionId | null {
    const step = stepBinding(link, source, type);
    if (step === null) {
        return null;
    }
    const callee = reference(link.tree, step);
    if (link.layout.releaseLooped(type)) {
        const executor = frameArgument(link, loop, true);
        return invoke2(link.tree, callee, value, executor);
    }
    return invoke1(link.tree, callee, value);
}

export function passStep(
    link: mut<Link>,
    target: InstanceId,
    source: InstanceKey | null,
    args: mut<IdList<Type>>,
): void {
    const input = link.names.families.stepInputs.at(target);
    if (input === null) {
        return;
    }
    const caller = link.genericRoutine;
    let step: Id<Binding> | null = null;
    if (caller !== null && source !== null) {
        const left = routineSubject(link.program, link.layout.selected, caller);
        const right = routineSubject(link.program, link.layout.selected, target);
        const declared = forwarded(link.program, left, right, source, input.declared);
        step = stepBinding(link, declared, input.type);
    }
    if (link.names.families.stepError(target)) {
        const error = link.stepError;
        if (step !== null && error !== null) {
            args.append(error);
        } else {
            args.append(
                link.layout.releasing.throws(input.type)
                    ? link.runtimeType(runtimeFailure)
                    : link.plain(intrinsicNever),
            );
        }
    }
    if (step === null) {
        const number = link.layout.steps.at(input.type);
        if (number === null) {
            const value = declaredType(link, null, input.type);
            const type = link.plain(new NamedArgument("T", value));
            const actual = link.layout.releasing.throws(input.type)
                ? link.runtimeType(runtimeFailure)
                : link.plain(intrinsicNever);
            const error = link.plain(new NamedArgument("E", actual));
            const runtime = link.runtime(runtimeEnd);
            args.append(link.typeOf2(runtime, type, error));
            return;
        }
        step = link.common(stepRelease(number));
    }
    args.append(link.plain(step));
}
