import { IdList } from "@base/identity/list";
import { Error, type mut, type uint32 } from "@platform/core";
import { Binding, temporary } from "../../tree/binding.js";
import { intrinsicNoneType } from "../../tree/intrinsic.js";
import { Parameter, conventionRead, SignatureInput } from "../../tree/type.js";
import { valueType } from "../types/typing.js";
import { type ExpressionId, invoke0, reference, typeValue } from "./expression.js";
import type { Link } from "./link.js";

export function loopInput(link: mut<Link>): SignatureInput {
    const executor = link.layout.selected.facts.driver.executor;
    if (executor === null) {
        throw new Error("A selected executor loan needs its closed type");
    }
    return new SignatureInput(conventionRead, valueType(link, executor));
}

// The loop of the thread as an input.
export function loopParameter(link: mut<Link>, inputs: mut<IdList<Parameter>>): ExpressionId {
    const binding = link.tree.bindings.add(temporary("executor", 2));
    const form = loopInput(link);
    inputs.append(link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
    return reference(link.tree, binding);
}

// The frame protocols keep the same arity for an empty input and an executor loan.
export function frameInput(link: mut<Link>, loan: boolean): SignatureInput {
    if (loan) {
        return loopInput(link);
    }
    return new SignatureInput(conventionRead, link.plain(intrinsicNoneType));
}

export function frameArgument(link: mut<Link>, loop: ExpressionId | null, loan: boolean): ExpressionId {
    if (!loan) {
        const type = link.plain(intrinsicNoneType);
        const empty = typeValue(link.tree, type);
        return invoke0(link.tree, empty);
    }
    if (loop === null) {
        throw new Error("A demanding frame needs its selected executor");
    }
    return loop;
}

export function closeLoan(link: Link, body: uint32): boolean {
    const result = link.layout.result(link.program, body);
    const inside = link.program.types.argument(result, 0);
    return link.layout.looped(body) || link.layout.releaseLooped(inside);
}

export function frameParameter(link: mut<Link>, inputs: mut<IdList<Parameter>>, loan: boolean): ExpressionId {
    // A protocol's keyword is part of its signature even for the empty argument.
    const binding = link.tree.bindings.add(new Binding("loop"));
    const form = frameInput(link, loan);
    inputs.append(link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
    return reference(link.tree, binding);
}
