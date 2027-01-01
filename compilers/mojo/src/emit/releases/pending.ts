import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Cleanup } from "@core/storage/layout";
import { Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { fieldAt, fieldRun } from "../../layout/class.js";
import { tagged } from "../../layout/union.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeTakeOption } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { intrinsicLen, intrinsicList, intrinsicOptional, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { FunctionItem, Method } from "../../tree/item.js";
import { operatorEqual, operatorNotEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Inferred, type Statement, While } from "../../tree/statement.js";
import { conventionChange, conventionEnd, conventionOwn, Outcome, Parameter, type Type } from "../../tree/type.js";
import { runtimeCall } from "../adapters/apply.js";
import { damaged } from "../adapters/runtime.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    member,
    method0,
    method1,
    reference,
    take,
    text,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { loopParameter } from "../frame/arguments.js";
import { valueType } from "../types/typing.js";
import { takeName } from "../values/fields.js";
import { hooked, stepRelease } from "./ending.js";
import { add, call } from "./stepped.js";

// Lowering §30.4. The order stack names the typed stack owning the next value.

function optional(link: mut<Link>, type: TypeId): Id<Type> {
    const owner = valueType(link, type);
    return link.typeOf1(intrinsicOptional, owner);
}

function stackType(link: mut<Link>, type: TypeId): Id<Type> {
    const item = optional(link, type);
    return link.typeOf1(intrinsicList, item);
}

function write(link: mut<Link>, name: string, inputs: IdList<Parameter>, statements: IdList<Statement>): void {
    const binding = link.common(name);
    const parameters = link.tree.parameters.run(inputs);
    const body = link.tree.block(statements);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(null, null), body, false, null)));
}

// A stack of Optional[T] has a public consuming operation even when T requires an explicit end.
// No value remains in a stack when the order stack is empty.
function consumeEmpty(link: mut<Link>, type: TypeId, stack: ExpressionId): ExpressionId {
    const form = optional(link, type);
    const constructor = typeValue(link.tree, form);
    const finish = member(link.tree, constructor, "deinit_assert_empty");
    const owner = take(link.tree, stack);
    return method1(link.tree, owner, "deinit_with", finish);
}

function stackOf(types: IdList<TypeRow>, type: TypeId): uint32 {
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        if (types.at(i).same(type)) {
            return i;
        }
    }
    throw new Error("An owner outside its recursive group");
}

// Each order entry identifies one typed value stack in this recursive group.
class Pending {
    readonly types: IdList<TypeRow>;
    readonly stacks: IdList<Expression>;
    readonly order: ExpressionId;

    constructor(types: owned<IdList<TypeRow>>, stacks: owned<IdList<Expression>>, order: ExpressionId) {
        this.types = move(types);
        this.stacks = move(stacks);
        this.order = order;
    }
}

function push(
    link: mut<Link>,
    body: mut<IdList<Statement>>,
    pending: Pending,
    type: TypeId,
    value: ExpressionId,
): void {
    const index = stackOf(pending.types, type);
    const form = optional(link, type);
    const make = typeValue(link.tree, form);
    const some = invoke1(link.tree, make, value);
    const put = method1(link.tree, pending.stacks.at(index), "append", some);
    call(link, body, put);
    const number = integer(link.tree, index);
    const schedule = method1(link.tree, pending.order, "append", number);
    call(link, body, schedule);
}

function changing(link: mut<Link>, inputs: mut<IdList<Parameter>>, name: string, form: Id<Type>): ExpressionId {
    const binding = link.tree.bindings.add(new Binding(name));
    inputs.append(link.tree.parameters.add(new Parameter(conventionChange, binding, form)));
    return reference(link.tree, binding);
}

// Only a consuming method can dismantle a non-deinitable native struct field by field.
export function pendingFields(link: mut<Link>, type: TypeId): Method {
    let types = link.names.structs.pending.members(type);
    const value = link.tree.addExpression(receiver);
    let inputs = new IdList<Parameter>();
    const number = link.plain(intrinsicUInt32);
    const form = link.typeOf1(intrinsicList, number);
    const order = changing(link, inputs, "order", form);
    let stacks = new IdList<Expression>();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const stack = stackType(link, types.at(i));
        stacks.append(changing(link, inputs, concat("pending_", decimal(i)), stack));
    }
    const pending = new Pending(move(types), move(stacks), order);
    const loop = link.layout.releaseLooped(type) ? loopParameter(link, inputs) : null;
    let body = new IdList<Statement>();
    const cleanup = link.program.cleanup(type);
    const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
    if (hook !== null && link.names.reached(hook)) {
        const end = hooked(link, hook, value, loop);
        call(link, body, end);
    }
    const fields = fieldRun(link.program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = fieldAt(link.program, type, i);
        if (!field.content.owned() || !link.layout.releasing.requiresPlan(field.type)) {
            continue;
        }
        const name = link.names.structs.field(type, field.name);
        const part = member(link.tree, value, name);
        const moved = take(link.tree, part);
        push(link, body, pending, field.type, moved);
    }
    const parameters = link.tree.parameters.run(inputs);
    const block = link.tree.block(body);
    const routine = new Routine(parameters, new Outcome(null, null), block, false, null);
    return new Method("release", conventionEnd, null, routine);
}

function pendingArm(
    link: mut<Link>,
    body: mut<IdList<Statement>>,
    pending: Pending,
    type: TypeId,
    value: ExpressionId,
): void {
    const tag = member(link.tree, value, "tag");
    let rest = new IdList<Statement>();
    const reason = text(link.tree, "Invalid recursive union tag");
    const stop = damaged(link, reason);
    call(link, rest, stop);
    let next = link.tree.block(rest);
    for (let i = link.program.types.memberCount(type); i > 0; i -= 1) {
        const arm = link.program.types.member(type, i - 1);
        const code = link.names.families.tag(link.program, type, arm);
        const number = integer(link.tree, code);
        const test = binary(link.tree, operatorEqual, tag, number);
        const owner = take(link.tree, value);
        const taking = takeName(link, type, arm);
        const item = method0(link.tree, owner, taking);
        let branch = new IdList<Statement>();
        if (link.layout.releasing.requiresPlan(arm)) {
            push(link, branch, pending, arm, item);
        } else {
            add(link, branch, new Evaluate(item, false));
        }
        const yes = link.tree.block(branch);
        let rows = new IdList<Statement>();
        add(link, rows, new If(test, yes, next));
        next = link.tree.block(rows);
    }
    const dispatch = link.tree.statement(next, 0);
    add(link, body, dispatch);
}

function consume(link: mut<Link>, pending: Pending, loop: ExpressionId | null, body: mut<IdList<Statement>>): void {
    const head = link.tree.bindings.add(new Binding("kind"));
    const pop = method0(link.tree, pending.order, "pop");
    add(link, body, new Inferred(head, pop, false));
    const kind = reference(link.tree, head);
    for (let i: uint32 = 0; i < pending.types.count(); i += 1) {
        const type = pending.types.at(i);
        let one = new IdList<Statement>();
        const stack = pending.stacks.at(i);
        const item = method0(link.tree, stack, "pop");
        const owner = runtimeCall(link, runtimeTakeOption, item);
        const binding = link.tree.bindings.add(new Binding("current"));
        add(link, one, new Inferred(binding, owner, false));
        const value = reference(link.tree, binding);
        if (tagged(link.program, type)) {
            pendingArm(link, one, pending, type, value);
        } else {
            let inputs = new IdList<Expression>();
            inputs.append(pending.order);
            for (let j: uint32 = 0; j < pending.stacks.count(); j += 1) {
                inputs.append(pending.stacks.at(j));
            }
            if (loop !== null) {
                inputs.append(loop);
            }
            const current = take(link.tree, value);
            const release = member(link.tree, current, "release");
            const end = invoke(link.tree, release, inputs);
            call(link, one, end);
        }
        const yes = link.tree.block(one);
        const number = integer(link.tree, i);
        const test = binary(link.tree, operatorEqual, kind, number);
        add(link, body, new If(test, yes, null));
    }
}

function driver(link: mut<Link>, types: owned<IdList<TypeRow>>, name: string, looped: boolean): void {
    let inputs = new IdList<Parameter>();
    const root = link.tree.bindings.add(new Binding("root"));
    const number = link.plain(intrinsicUInt32);
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, root, number)));
    let stacks = new IdList<Expression>();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const binding = link.tree.bindings.add(new Binding(concat("pending_", decimal(i))));
        const form = stackType(link, types.at(i));
        inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, binding, form)));
        stacks.append(reference(link.tree, binding));
    }
    const loop = looped ? loopParameter(link, inputs) : null;
    let body = new IdList<Statement>();
    const codes = link.tree.bindings.add(new Binding("order"));
    const form = link.typeOf1(intrinsicList, number);
    const make = typeValue(link.tree, form);
    const first = reference(link.tree, root);
    const initial = invoke0(link.tree, make);
    add(link, body, new Inferred(codes, initial, false));
    const order = reference(link.tree, codes);
    const begin = method1(link.tree, order, "append", first);
    call(link, body, begin);
    let actions = new IdList<Statement>();
    const pending = new Pending(move(types), move(stacks), order);
    consume(link, pending, loop, actions);
    const step = link.tree.block(actions);
    const len = link.tree.addExpression(intrinsicLen);
    const count = invoke1(link.tree, len, order);
    const zero = integer(link.tree, 0);
    const more = binary(link.tree, operatorNotEqual, count, zero);
    add(link, body, new While(more, step));
    for (let i: uint32 = 0; i < pending.types.count(); i += 1) {
        const end = consumeEmpty(link, pending.types.at(i), pending.stacks.at(i));
        call(link, body, end);
    }
    write(link, name, inputs, body);
}

export function owningRelease(link: mut<Link>, type: TypeId, number: uint32): void {
    let types = link.names.structs.pending.members(type);
    const root = stackOf(types, type);
    const name = concat("end_group_", decimal(types.at(0).position));
    const looped = link.layout.releaseLooped(type);
    const input = link.tree.bindings.add(new Binding("value"));
    const form = valueType(link, type);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, input, form)));
    let args = new IdList<Expression>();
    let body = new IdList<Statement>();
    args.append(integer(link.tree, root));
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const stack = stackType(link, types.at(i));
        const list = typeValue(link.tree, stack);
        if (i !== root) {
            args.append(invoke0(link.tree, list));
        } else {
            const item = optional(link, type);
            const make = typeValue(link.tree, item);
            const value = reference(link.tree, input);
            const owner = take(link.tree, value);
            const some = invoke1(link.tree, make, owner);
            const binding = link.tree.bindings.add(new Binding("initial"));
            const empty = invoke0(link.tree, list);
            add(link, body, new Inferred(binding, empty, false));
            const initial = reference(link.tree, binding);
            const append = method1(link.tree, initial, "append", some);
            call(link, body, append);
            args.append(take(link.tree, initial));
        }
    }
    if (looped) {
        args.append(loopParameter(link, inputs));
    }
    if (root === 0) {
        driver(link, move(types), name, looped);
    }
    const runner = link.common(name);
    const callee = reference(link.tree, runner);
    const run = invoke(link.tree, callee, args);
    call(link, body, run);
    write(link, stepRelease(number), inputs, body);
}
