import { driven } from "../adapters/mixed.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    runtimeAddress,
    runtimeAnswer,
    runtimeCloseframe,
    runtimeFailure,
    runtimeHeadat,
    runtimeLoop,
    type RuntimeName,
    runtimeRunframe,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { FunctionItem } from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement, Variable } from "../../tree/statement.js";
import { Parameter, conventionRead, Outcome, type Type } from "../../tree/type.js";
import { callbackSlot, makeCallbacks } from "./callbacks.js";
import { applied2, runtimeCall } from "../adapters/apply.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke0,
    invoke2,
    member,
    method2,
    reference,
    take,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { frameTypeAt, loopParameter, typeOf1, valueType } from "./typing.js";

// The name of the function that makes a loop for the frames of the program.
export const newLoopName = "newloop";

// The type of the frame at a position: first those of the bodies, then those of native code.
function formAt(link: mut<Link>, position: uint32): Id<Type> {
    const count = link.names.frames.count();
    if (position >= count) {
        return answerType(link, position - count);
    }
    return frameTypeAt(link, position);
}

// def stepframes(at: Address, mut loop: Loop): a branch for each frame that needs the loop.
function branching(link: mut<Link>, name: string, action: RuntimeName, fails: boolean): Id<Binding> {
    let inputs = new IdList<Parameter>();
    const at = link.tree.bindings.add(new Binding("at"));
    const address = link.runtimeType(runtimeAddress);
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, at, address)));
    const loop = loopParameter(link, inputs);
    let statements = new IdList<Statement>();
    const count = link.names.frames.count();
    const total = count + rowCount(link.names.frames.answers);
    for (let position: uint32 = 0; position < total; position += 1) {
        if (position < count && !link.layout.looped(link.names.frames.row(position).body)) {
            continue;
        }
        const driver = link.names.driver;
        if (
            position < count &&
            link.names.functions.mixed &&
            (driven(link, position) ||
                (driver !== null && link.names.frames.row(position).body === driver.main.position))
        ) {
            continue;
        }
        const form = formAt(link, position);
        const here = reference(link.tree, at);
        const call = applied2(link, action, form, here, loop);
        let inside = new IdList<Statement>();
        inside.append(link.tree.addStatement(new Evaluate(call, true)));
        inside.append(link.tree.addStatement(new Return(null)));
        const from = reference(link.tree, at);
        const head = runtimeCall(link, runtimeHeadat, from);
        const number = member(link.tree, head, "number");
        const wanted = integer(link.tree, position + 1);
        const test = binary(link.tree, operatorEqual, number, wanted);
        const taken = link.tree.block(inside);
        statements.append(link.tree.addStatement(new If(test, taken, null)));
    }
    const binding = link.tree.bindings.add(new Binding(name));
    const error = fails ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    const body = link.tree.block(statements);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(null, error), body, false, null)));
    return binding;
}

// Answer[Int32]
function answerType(link: mut<Link>, position: uint32): Id<Type> {
    const row = rowAt(link.names.frames.answers, position);
    const inner = link.program.types.argument(row.result, 0);
    const binding = link.runtime(runtimeAnswer);
    const value = valueType(link, inner);
    return typeOf1(link, binding, value);
}

function makeLoop(link: mut<Link>, callee: ExpressionId): ExpressionId {
    if (!link.names.frames.stepped(link.layout)) {
        return invoke0(link.tree, callee);
    }
    const step = branching(link, "stepframes", runtimeRunframe, false);
    const close = branching(link, "closeframes", runtimeCloseframe, true);
    const first = reference(link.tree, step);
    const second = reference(link.tree, close);
    return invoke2(link.tree, callee, first, second);
}

export function writeFrames(link: mut<Link>): void {
    if (!link.layout.executor.previous()) {
        return;
    }
    const loop = link.runtime(runtimeLoop);
    const callee = reference(link.tree, loop);
    const type = link.plain(loop);
    let value = makeLoop(link, callee);
    let statements = new IdList<Statement>();
    if (rowCount(link.names.functions.edges) !== 0) {
        const local = link.tree.bindings.add(new Binding("loop"));
        statements.append(link.tree.addStatement(new Variable(local, type, value)));
        const target = reference(link.tree, local);
        const number = callbackSlot(link);
        const maker = link.common(makeCallbacks);
        const address = reference(link.tree, maker);
        const call = method2(link.tree, target, "fill", number, address);
        statements.append(link.tree.addStatement(new Evaluate(call, true)));
        const result = reference(link.tree, local);
        value = take(link.tree, result);
    }
    statements.append(link.tree.addStatement(new Return(value)));
    const binding = link.tree.bindings.add(new Binding(newLoopName));
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    const taken = link.tree.block(statements);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(type, null), taken, false, null)));
}
