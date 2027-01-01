import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is } from "@platform/core";
import type { mut, owned, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { invoke, invoke0, invoke1, invoke2, invoke3, reference, typeValue, take } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { declaredType, valueType, whichType } from "../types/typing.js";
import {
    runtimeAcknowledgedindex,
    runtimeAddressof,
    runtimeLend,
    runtimeLendmaybe,
    runtimeLendmaybebox,
    runtimeLendmut,
    runtimeObjectof,
    runtimePackedat,
    runtimePlaceas,
    runtimePlaceat,
    runtimeViewarray,
    runtimeViewlist,
    runtimeFromnative,
} from "../../runtime/catalog.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Invoke, Load, Member, Subscript, Receiver, Reference, Specialize } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { Handler, Protect, Raise } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";

// name[T](input)
export function applied(link: mut<Link>, name: RuntimeName, type: Id<Type>, input: ExpressionId): ExpressionId {
    const binding = link.runtime(name);
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const callee = link.tree.addExpression(new Specialize(binding, run));
    return invoke1(link.tree, callee, input);
}

// name[T]()
export function appliedTo(link: mut<Link>, name: RuntimeName, type: Id<Type>): ExpressionId {
    const binding = link.runtime(name);
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const callee = link.tree.addExpression(new Specialize(binding, run));
    const inputs = new IdList<Expression>();
    return invoke(link.tree, callee, inputs);
}

// name[T](first, second)
export function applied2(
    link: mut<Link>,
    name: RuntimeName,
    type: Id<Type>,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    const binding = link.runtime(name);
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const callee = link.tree.addExpression(new Specialize(binding, run));
    return invoke2(link.tree, callee, first, second);
}

// Follow projections back to storage. A conversion to the type of a loan would lend a temporary.
export function hasStorage(link: Link, input: ExpressionId): boolean {
    let at = input;
    while (true) {
        const row = link.tree.expressions.at(at);
        if (is<Reference>(row) && !link.tree.form(at).staticText && !link.tree.form(at).textSpan) {
            return true;
        }
        if (is<Receiver>(row) || is<Load>(row)) {
            return true;
        }
        if (is<Subscript>(row)) {
            at = row.value;
            continue;
        }
        if (is<Member>(row)) {
            at = row.value;
            continue;
        }
        if (!is<Invoke>(row)) {
            break;
        }
        if (row.byReference || link.calls(at, runtimePlaceat) || link.calls(at, runtimeAcknowledgedindex)) {
            return true;
        }
        const callee = link.tree.expressions.at(row.callee);
        if (is<Specialize>(callee) && link.staticPlace(callee.callee)) {
            return true;
        }
        if (link.calls(at, runtimePlaceas) || link.calls(at, runtimePackedat)) {
            at = link.tree.expressions.item(row.inputs, 0);
            continue;
        }
        break;
    }
    return false;
}

export function requirePlace(link: Link, input: ExpressionId): void {
    if (hasStorage(link, input)) {
        return;
    }
    throw new Error("A Mojo loan needs a place with storage");
}

export function requireLoanType(link: mut<Link>, actual: TypeId, wanted: TypeId): void {
    if (actual.same(wanted)) {
        return;
    }
    const given = valueType(link, actual);
    const needed = valueType(link, wanted);
    if (!given.same(needed)) {
        throw new Error("A Mojo loan cannot convert its place to another type");
    }
}

export function runtimeCall(link: mut<Link>, name: RuntimeName, input: ExpressionId): ExpressionId {
    const called = name.name;
    if (
        called === runtimeLend.name ||
        called === runtimeLendmut.name ||
        called === runtimeLendmaybe.name ||
        called === runtimeLendmaybebox.name ||
        called === runtimeObjectof.name ||
        called === runtimeViewlist.name ||
        called === runtimeViewarray.name ||
        called === runtimeAddressof.name
    ) {
        requirePlace(link, input);
    }
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    return invoke1(link.tree, callee, input);
}

export function runtimeCall2(
    link: mut<Link>,
    name: RuntimeName,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    return invoke2(link.tree, callee, first, second);
}

export function runtimeCall3(
    link: mut<Link>,
    name: RuntimeName,
    first: ExpressionId,
    second: ExpressionId,
    third: ExpressionId,
): ExpressionId {
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    return invoke3(link.tree, callee, first, second, third);
}

export function runtimeCalls(link: mut<Link>, name: RuntimeName, inputs: IdList<Expression>): ExpressionId {
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    return invoke(link.tree, callee, inputs);
}

// Which[1](), the first input of every constructor except the first one of its class.
export function whichConstructor(link: mut<Link>, number: uint32): ExpressionId {
    const type = whichType(link, number);
    const callee = typeValue(link.tree, type);
    return invoke0(link.tree, callee);
}

// Point(x=a, y=b), an object with all its fields. A class with written constructors has one more that takes them.
export function newObject(
    link: mut<Link>,
    type: TypeId,
    source: TypeId | null,
    fields: owned<IdList<Expression>>,
): ExpressionId {
    const form = declaredType(link, source, type);
    const callee = typeValue(link.tree, form);
    const whole = link.names.constructors.whole(type);
    if (whole === null) {
        return invoke(link.tree, callee, fields);
    }
    let inputs = new IdList<Expression>();
    inputs.append(whichConstructor(link, whole));
    for (let position: uint32 = 0; position < fields.count(); position += 1) {
        inputs.append(fields.at(position));
    }
    return invoke(link.tree, callee, inputs);
}

// try: body, except error: raise fromnative(error^, "src/main.ts:3:5")
export function caught(link: mut<Link>, body: IdList<Statement>, place: ExpressionId): Statement {
    const error = link.tree.bindings.add(new Binding("error"));
    const given = reference(link.tree, error);
    const moved = take(link.tree, given);
    const failure = runtimeCall2(link, runtimeFromnative, moved, place);
    let rest = new IdList<Statement>();
    rest.append(link.tree.addStatement(new Raise(failure)));
    const handled = link.tree.block(rest);
    const block = link.tree.block(body);
    return new Protect(block, new Handler(error, handled), null);
}

// Lowering §23.2. A damaged installation is outside the catchable failure route.
export function damaged(link: mut<Link>, message: ExpressionId): ExpressionId {
    const abort = link.library("std.os", "abort");
    const callee = reference(link.tree, abort);
    return invoke1(link.tree, callee, message);
}
