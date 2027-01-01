import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { is, Error } from "@platform/core";
import type { mut, uint32 } from "@platform/core";
import { Task, Host } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";
import { applied, applied2, runtimeCall } from "../adapters/apply.js";
import { method0, binary, integer, invoke0, member, reference } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { ending, closeFrames, closeInline } from "../releases/ending.js";
import { closeLoan, frameArgument, frameParameter, loopInput } from "../frame/arguments.js";
import { frameTypeAt, valueType } from "./typing.js";
import {
    runtimeFreeframe,
    runtimePlaceat,
    runtimeBase,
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
import { Protect, Evaluate, If, Return } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import { Parameter, conventionRead, Outcome } from "../../tree/type.js";
import type { Type } from "../../tree/type.js";

// Erased child addresses carry the number assigned by selection/frames.
// Only this dispatch recovers the closed frame type and its entry origins.

export const stepFrames = "stepframes";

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
        const place = reference(link.tree, at);
        const argument = demanding ? frameArgument(link, loop, loan) : loop;
        let inside = new IdList<Statement>();
        let eager = false;
        if (index < count) {
            const body = link.layout.selected.body(link.names.frames.row(index).body, new Host());
            if (is<Task>(body.form) && !body.canSuspend) {
                if (!close) {
                    continue;
                }
                const result = link.program.types.argument(body.signature.result.type, 0);
                discardAnswer(link, result, place, loan ? argument : null, inside);
                eager = true;
            }
        }
        if (!eager) {
            const form = frameAt(link, index);
            const call = applied2(link, action, form, place, argument);
            inside.append(link.tree.addStatement(new Evaluate(call, true)));
        }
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

function discardAnswer(
    link: mut<Link>,
    result: TypeId,
    at: ExpressionId,
    loop: ExpressionId | null,
    inside: mut<IdList<Statement>>,
): void {
    const item = valueType(link, result);
    const base = link.runtime(runtimeBase);
    const form = link.typeOf1(base, item);
    const free = applied(link, runtimeFreeframe, form, at);
    const release = link.tree.addStatement(new Evaluate(free, true));
    if (!link.layout.releasing.has(result)) {
        inside.append(release);
        return;
    }
    const storage = applied(link, runtimePlaceat, form, at);
    const value = member(link.tree, storage, "value");
    const test = method0(link.tree, value, "there");
    const taken = method0(link.tree, value, "take");
    const end = ending(link, result, taken, loop);
    let actions = new IdList<Statement>();
    actions.append(link.tree.addStatement(end));
    const filled = link.tree.block(actions);
    let work = new IdList<Statement>();
    work.append(link.tree.addStatement(new If(test, filled, null)));
    const body = link.tree.block(work);
    let tail = new IdList<Statement>();
    tail.append(release);
    const cleanup = link.tree.block(tail);
    inside.append(link.tree.addStatement(new Protect(body, null, cleanup)));
}
