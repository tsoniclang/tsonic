import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { runtimeCall } from "../adapters/apply.js";
import { typeValue, load } from "./expression.js";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import { wildcard } from "../types/typing.js";
import { loanForm } from "../../layout/loan.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeLend, runtimeLendmut } from "../../runtime/catalog.js";
import { Invoke } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicRebind } from "../../tree/intrinsic.js";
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
    return content.mutable() ? heldChange : heldRead;
}

export function holding(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    if (held.same(heldValue)) {
        return value;
    }
    const change = held.same(heldChange);
    const row = link.tree.form(value).place.projection;
    if (row !== null && row.change !== null && row.change === change) {
        return row.pointer;
    }
    return runtimeCall(link, change ? runtimeLendmut : runtimeLend, value);
}

export function exposed(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    if (held.same(heldValue)) {
        return value;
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
    const form = link.typeOf1(intrinsicRebind, type);
    const callee = typeValue(link.tree, form);
    let argumentsList = new IdList<Expression>();
    argumentsList.append(place);
    const argumentsRun = link.tree.expressions.run(argumentsList);
    return link.tree.addExpression(new Invoke(callee, argumentsRun, true));
}
