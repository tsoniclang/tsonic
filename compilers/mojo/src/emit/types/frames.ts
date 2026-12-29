// Erased child addresses carry the number assigned by selection/frames.
// Only this dispatch recovers the closed frame type and its entry origins.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import { Error } from "@platform/core";
import {
    runtimeAddress,
    runtimeSubscription,
    runtimeCloseframe,
    runtimeFailure,
    runtimeHeadat,
    runtimeRunframe,
    runtimeUnreached,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { FunctionItem } from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";

import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { Parameter, conventionRead, Outcome, type Type } from "../../tree/type.js";
import { applied2, runtimeCall } from "../adapters/apply.js";
import { binary, integer, invoke0, member, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { closeLoan, frameArgument, frameParameter, frameTypeAt, loopInput, valueType } from "./typing.js";

export const stepFrames = "stepframes";
export const closeFrames = "closeframes";
export const closeInline = "closeinline";

function frameAt(link: mut<Link>, index: uint32): Id<Type> {
    const count = link.names.frames.count();
    if (index < count) {
        return frameTypeAt(link, index);
    }
    const install = link.layout.selected.facts.driver.install;
    if (install === null) {
        throw new Error("Subscription dispatch without its selected installer");
    }
    const executor = loopInput(link);
    const stop = link.program.instance(install).signature.result;
    const value = valueType(link, stop);
    const name = link.runtime(runtimeSubscription);
    return link.typeOf2(name, executor.type, value);
}

function dispatch(link: mut<Link>, close: boolean, demanding: boolean): void {
    let inputs = new IdList<Parameter>();
    const at = link.tree.bindings.add(new Binding("at"));
    const address = link.runtimeType(runtimeAddress);
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, at, address)));
    const loop = frameParameter(link, inputs, demanding);
    let statements = new IdList<Statement>();
    const count = link.names.frames.count();
    const total = link.layout.selected.facts.driver.install === null ? count : count + 1;
    const action = close ? runtimeCloseframe : runtimeRunframe;
    for (let index: uint32 = 0; index < total; index += 1) {
        if (index < count && !link.names.frames.dispatched(link.program, link.layout, index)) {
            continue;
        }
        const loan =
            index >= count ||
            (close
                ? closeLoan(link, link.names.frames.row(index).body)
                : link.layout.looped(link.names.frames.row(index).body));
        if (loan && !demanding) {
            continue;
        }
        const form = frameAt(link, index);
        const place = reference(link.tree, at);
        const argument = demanding ? frameArgument(link, loop, loan) : loop;
        const call = applied2(link, action, form, place, argument);
        let inside = new IdList<Statement>();
        inside.append(link.tree.addStatement(new Evaluate(call, true)));
        inside.append(link.tree.addStatement(new Return(null)));
        const from = reference(link.tree, at);
        const head = runtimeCall(link, runtimeHeadat, from);
        const number = member(link.tree, head, "number");
        const wanted = integer(link.tree, index + 1);
        const test = binary(link.tree, operatorEqual, number, wanted);
        const branch = link.tree.block(inside);
        statements.append(link.tree.addStatement(new If(test, branch, null)));
    }
    const fail = link.runtime(runtimeUnreached);
    const callee = reference(link.tree, fail);
    const call = invoke0(link.tree, callee);
    statements.append(link.tree.addStatement(new Evaluate(call, true)));
    const inline = !demanding && link.layout.selected.facts.driver.executor !== null;
    const binding = link.common(close ? (inline ? closeInline : closeFrames) : stepFrames);
    const error = close ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    const body = link.tree.block(statements);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(null, error), body, false, null)));
}

export function writeFrames(link: mut<Link>): void {
    const demanding = link.layout.selected.facts.driver.executor !== null;
    dispatch(link, false, demanding);
    dispatch(link, true, demanding);
    if (demanding && link.names.frames.closesInline(link.program, link.layout)) {
        dispatch(link, true, false);
    }
}
