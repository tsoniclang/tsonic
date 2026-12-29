import { CoreDeclaration } from "../../names/declarations/core.js";
import { ungroup } from "../../names/modules/resolution.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import { ArrayLiteral, Arrow, Call, Construct } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { complete, hasLonger } from "../closures/arrows.js";
import { PartialCall } from "../inputs/callee.js";
import { type Invocation } from "./calls.js";
import { ArrowSite } from "../closures/captures.js";
import type { Context } from "../context/context.js";
import { writtenNumber, type WrittenNumber } from "../values/literals.js";
import type { Overloads } from "../inference/overloads.js";

// An argument that needs the parameter before it has a type.
export type Waiting = WrittenNumber | ArrowSite | ArraySite;

export class ArraySite implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(node: NodeId) {
        this.node = node;
    }
}

// The arrow, also in parentheses and in `move(…)`.
function arrowAt(context: Context, node: NodeId): ArrowSite | null {
    const syntax = context.bindings.syntax();
    const site = ungroup(syntax, node);
    const data = syntax.production(site);
    let arrow = site;
    let moving = false;
    if (is<Call>(data)) {
        if (data.inputs.count !== 1 || data.typeArguments !== null) {
            return null;
        }
        const target = context.bindings.callTarget(site);
        if (!is<CoreDeclaration>(target) || !target.isMoveOperation()) {
            return null;
        }
        arrow = ungroup(syntax, syntax.child(site, data.inputs.first));
        moving = true;
    }
    return is<Arrow>(syntax.production(arrow)) ? new ArrowSite(arrow, site, moving) : null;
}

// An arrow with a part that is not written.
export function waitingArrow(context: Context, node: NodeId): ArrowSite | null {
    const site = arrowAt(context, node);
    return site === null || complete(context, site.arrow) ? null : site;
}

export function waiting(
    context: Context,
    target: PartialCall | Overloads,
    invocation: Invocation,
    position: uint32,
): Waiting | null {
    const syntax = context.bindings.syntax();
    if (position === 0 && invocation.base !== null) {
        return null;
    }
    // The operator has already put each typed operand on the stack, including a refused destination.
    const operator = invocation.operator;
    if (operator !== null && (position === 0 ? operator.left : operator.right) !== null) {
        return null;
    }
    const node = invocation.argument(context.bindings, position);
    const number = writtenNumber(syntax, node);
    if (number !== null) {
        return number;
    }
    if (is<ArrayLiteral>(syntax.production(ungroup(syntax, node)))) {
        if (!is<Call | Construct>(syntax.production(invocation.call))) {
            return null;
        }
        const known =
            is<PartialCall>(target) && !context.headers.types().open(invocation.place(context, target, position).type);
        return known ? null : new ArraySite(node);
    }
    const site = arrowAt(context, node);
    if (site === null) {
        return null;
    }
    // An overload can have more inputs than an arrow whose parts are all written.
    if (!is<PartialCall>(target)) {
        return site;
    }
    const input = invocation.place(context, target, position).type;
    if (!context.headers.types().open(input)) {
        return null;
    }
    return complete(context, site.arrow) && !hasLonger(context, site.arrow, input) ? null : site;
}
