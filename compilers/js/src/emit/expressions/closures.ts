import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { FunctionValue } from "@core/bodies/expressions";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { type Binding, type Forward, Host, type SelectedBody } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { cell } from "../../layout/loans/forms.js";
import { releaseName, stepName } from "../../layout/model/view.js";
import { runtimeUnwindClosure } from "../../runtime/catalog.js";
import { Binding as Native } from "../../tree/binding.js";
import { Arrow, Assign, Element, type Expression } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Routine } from "../../tree/routine.js";
import { If, type Statement, Variable } from "../../tree/statement.js";
import { endParameter, Parts } from "../cleanup/unwind.js";
import { fromOrigin } from "../frame/bindings.js";
import { Closed } from "../frame/closed.js";
import { type ExpressionId, integer, list, member, nothing, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { ClosureSite } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { Stored } from "../frame/address.js";

export function closure(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    captures: List<Stored>,
    forward: Forward | null,
): ExpressionId {
    const target = node.functionId;
    if (forward !== null) {
        const helper = frame.link.host(source.program, forward.number);
        return reference(frame.link.tree, helper);
    }
    if (is<Id<ClosureKey>>(target)) {
        const number = source.layout.selection.facts.bodies.closure(target);
        if (!source.layout.selection.facts.index.body(number)) {
            return nothing(frame.link.tree);
        }
        const body = source.layout.selection.body(number, new Host());
        let environment = createList<Stored>();
        for (let i: uint32 = 0; i < rowCount(captures); i += 1) {
            const binding = body.binding(rowAt(body.signature.captures, i));
            const value = home(frame, source, binding, rowAt(captures, i));
            appendRow(environment, value);
        }
        const id = frame.link.tree.reserveFunction();
        let result = id;
        let pending: Id<Native> | null = null;
        if (owns(source, body)) {
            const type = source.program.closure(target).type;
            if (source.program.callableOnce(type)) {
                pending = frame.link.tree.bindings.add(new Native("pending", 1));
                const live = frame.link.tree.addExpression(new TruthLiteral(true));
                frame.statement(new Variable(pending, live));
            }
            const action = endAction(frame, source, body, environment, pending);
            result = attach(frame, action, source.layout.releasing.group(type) !== null, id);
        }
        frame.link.requestClosure(new ClosureSite(number, id, frame.depth, move(environment), pending));
        return result;
    }
    if (is<Id<InstanceKey>>(target)) {
        const number = source.layout.selection.facts.bodies.instance(target);
        if (!source.layout.selection.facts.index.body(number)) {
            return nothing(frame.link.tree);
        }
        const native = frame.link.instance(source.program, target);
        return reference(frame.link.tree, native);
    }
    if (!source.layout.selection.facts.index.external(target)) {
        return nothing(frame.link.tree);
    }
    const native = frame.link.external(source.program, target, false);
    return reference(frame.link.tree, native);
}

function home(frame: mut<Frame>, source: Source, binding: Binding, value: Stored): Stored {
    if (!binding.mode.owned()) {
        return value;
    }
    if (cell(source.program.types, binding)) {
        let items = new IdList<Expression>();
        items.append(value.value);
        const box = list(frame.link.tree, items);
        const named = fromOrigin(frame.link, binding.name, binding.names);
        return new Stored(frame.keep(box, named.wanted), null);
    }
    if (!binding.mutable) {
        return value;
    }
    const named = fromOrigin(frame.link, binding.name, binding.names);
    const id = frame.link.tree.bindings.add(named);
    frame.statement(new Variable(id, value.value));
    return new Stored(reference(frame.link.tree, id), null);
}

function owns(source: Source, body: SelectedBody): boolean {
    for (let i: uint32 = 0; i < rowCount(body.signature.captures); i += 1) {
        const binding = body.binding(rowAt(body.signature.captures, i));
        if (binding.mode.owned() && source.layout.releasing.has(binding.type)) {
            return true;
        }
    }
    return false;
}

// Use the closure's own type. A repeatable supplier may be delivered as
// consuming without changing the point where ownership leaves its captures.
function endAction(
    frame: mut<Frame>,
    source: Source,
    body: SelectedBody,
    captures: List<Stored>,
    pending: Id<Native> | null,
): ExpressionId {
    const target = body.id;
    if (!is<Id<ClosureKey>>(target)) {
        throw new Error("Expected a lexical closure");
    }
    const type = source.program.closure(target).type;
    let inputs = new IdList<Native>();
    if (source.layout.releasing.group(type) !== null) {
        inputs.append(frame.link.tree.bindings.add(new Native("work", 1)));
    }
    const work = inputs.count() === 0 ? null : reference(frame.link.tree, inputs.at(0));
    const executor = endParameter(frame.link, inputs, source.layout.selection.facts.needsExecutorRelease(type));
    const types = new Closed(source.program, source.layout, executor);
    let parts = new Parts(types, type);
    for (let i = rowCount(captures); i > 0; i -= 1) {
        const binding = body.binding(rowAt(body.signature.captures, i - 1));
        if (!binding.mode.owned() || !source.layout.releasing.has(binding.type)) {
            continue;
        }
        let value = rowAt(captures, i - 1).value;
        if (cell(source.program.types, binding)) {
            const zero = integer(frame.link.tree, 0);
            value = frame.link.tree.addExpression(new Element(value, zero));
        }
        parts.add(frame.link, binding.type, value);
    }
    const ends = parts.finish(frame.link, work);
    let block = frame.link.tree.block(ends);
    if (pending !== null) {
        const live = reference(frame.link.tree, pending);
        let guard = new IdList<Statement>();
        guard.append(frame.link.tree.addStatement(new If(live, block, null)));
        block = frame.link.tree.block(guard);
    }
    const routine = new Routine(frame.link.tree.bindings.run(inputs), block);
    return frame.link.tree.addExpression(new Arrow(routine, false, false));
}

function attach(frame: mut<Frame>, action: ExpressionId, grouped: boolean, fn: ExpressionId): ExpressionId {
    const owner = frame.keep(fn, "closure");
    const method = member(frame.link.tree, owner, grouped ? stepName : releaseName);
    const install = frame.link.tree.addExpression(new Assign(method, action));
    frame.effect(install);
    if (grouped) {
        const binding = frame.link.runtime(runtimeUnwindClosure);
        const start = reference(frame.link.tree, binding);
        const release = member(frame.link.tree, owner, releaseName);
        const write = frame.link.tree.addExpression(new Assign(release, start));
        frame.effect(write);
    }
    return owner;
}
