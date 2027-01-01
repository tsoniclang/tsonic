import type { Binding } from "../../tree/binding.js";
import { Inferred, Variable } from "../../tree/statement.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { runtimeCall } from "../adapters/apply.js";
import { typeValue, load, invoke1, member } from "./expression.js";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import { spanArm, wildcard } from "../types/typing.js";
import { loanForm } from "../../layout/loan.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeLend, runtimeLendmut } from "../../runtime/catalog.js";
import { Invoke, Reference } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import {
    type Intrinsic,
    intrinsicOriginOf,
    intrinsicRebind,
    intrinsicRebindVar,
    intrinsicStringSpan,
    intrinsicTypeOf,
} from "../../tree/intrinsic.js";
import { AbsentLiteral } from "../../tree/literal.js";
import type { Type } from "../../tree/type.js";

class Held implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Held): boolean {
        return this.label === other.label;
    }
}

export type { Held };

// The value itself, or a loan that says everything.
export const heldValue = new Held("value");

// A pointer for reading, or for change.
export const heldRead = new Held("read");

export const heldSpan = new Held("span");

export const heldChange = new Held("change");

// How a slot or a field holds something of this type.
export function heldAs(link: Link, type: TypeId, content: PassingMode): Held {
    if (
        content.owned() ||
        (link.inDevice() && link.gpu.registerRead(type, content)) ||
        loanForm(link.program, type, content.mutable()).whole
    ) {
        return heldValue;
    }
    if (content.read() && spanArm(link, type)) {
        return heldSpan;
    }
    return content.mutable() ? heldChange : heldRead;
}

export function holding(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    if (held.same(heldValue)) {
        return value;
    }
    if (held.same(heldSpan)) {
        if (link.tree.form(value).textSpan) {
            return value;
        }
        const name = link.tree.addExpression(intrinsicStringSpan);
        const span = invoke1(link.tree, name, value);
        return link.tree.asSpan(span);
    }
    const change = held.same(heldChange);
    const row = link.tree.form(value).place.projection;
    if (row !== null && row.change !== null && row.change === change) {
        return row.pointer;
    }
    return runtimeCall(link, change ? runtimeLendmut : runtimeLend, value);
}

// origin_of(owner) for lend(owner), and type_of(loan).origin for every other loan.
export function originOf(link: mut<Link>, loan: ExpressionId): ExpressionId {
    const row = link.tree.expressions.at(loan);
    if (is<Invoke>(row)) {
        const callee = link.tree.expressions.at(row.callee);
        const lend = link.runtime(runtimeLend);
        if (is<Reference>(callee) && callee.binding.same(lend)) {
            const name = link.tree.addExpression(intrinsicOriginOf);
            const place = link.tree.expressions.item(row.inputs, 0);
            return invoke1(link.tree, name, place);
        }
    }
    const typeOf = link.tree.addExpression(intrinsicTypeOf);
    const form = invoke1(link.tree, typeOf, loan);
    return member(link.tree, form, "origin");
}

export function exposed(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    if (held.same(heldValue)) {
        return value;
    }
    if (held.same(heldSpan)) {
        return link.tree.asSpan(value);
    }
    return load(link.tree, value, held.same(heldChange));
}

export function flagField(scope: uint32, position: uint32): string {
    return concat(concat(concat("flag_", decimal(scope)), "_"), decimal(position));
}

export function concreteField(link: mut<Link>, type: Id<Type>, place: ExpressionId): ExpressionId {
    if (!wildcard(link, type)) {
        return place;
    }
    // The maker instantiates the parameterized field with this exact type.
    return rebound(link, intrinsicRebind, type, place);
}

// The same value with other origins in its type. Mojo refuses it if anything else differs.
export function rebound(link: mut<Link>, name: Intrinsic, type: Id<Type>, place: ExpressionId): ExpressionId {
    const form = link.typeOf1(name, type);
    const callee = typeValue(link.tree, form);
    let argumentsList = new IdList<Expression>();
    argumentsList.append(place);
    const argumentsRun = link.tree.expressions.run(argumentsList);
    return link.tree.addExpression(new Invoke(callee, argumentsRun, true));
}

// The value in the declared type of a variable.
export function converted(link: mut<Link>, type: Id<Type>, value: ExpressionId): ExpressionId {
    return is<AbsentLiteral>(link.tree.expressions.at(value)) ? value : rebound(link, intrinsicRebindVar, type, value);
}

// Mojo infers the origins of a local from its value. A local that receives another loan later needs a declared type.
export function initialized(
    link: Link,
    name: Id<Binding>,
    type: Id<Type>,
    value: ExpressionId,
    changes: boolean,
): Variable | Inferred {
    // Mojo infers no type from None alone.
    const empty = is<AbsentLiteral>(link.tree.expressions.at(value));
    return !changes && !empty && wildcard(link, type)
        ? new Inferred(name, value, false)
        : new Variable(name, type, value);
}
