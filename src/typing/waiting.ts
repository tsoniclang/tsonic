import { CoreDeclaration } from "../names/core.js";
import { is, type uint32 } from "../platform/core.js";
import { Arrow, Call } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import { complete } from "./arrows.js";
import { PartialCall } from "./callee.js";
import { type Invocation, ungroup } from "./calls.js";
import { ArrowSite } from "./captures.js";
import type { Context } from "./context.js";
import { writtenNumber, type WrittenNumber } from "./literals.js";
import type { Overloads } from "./overloads.js";

// An argument that needs the parameter before it has a type.
export type Waiting = WrittenNumber | ArrowSite;

// An arrow with a part that is not written, also in parentheses and in `move(…)`.
export function waitingArrow(context: Context, node: NodeId): ArrowSite | null {
    const syntax = context.bindings.syntax();
    const site = ungroup(syntax, node);
    const data = syntax.production(site);
    let arrow = site;
    let moving = false;
    if (is<Call>(data)) {
        if (data.inputs.count !== 1 || data.typeArguments !== null) return null;
        const target = context.bindings.callTarget(site);
        if (!is<CoreDeclaration>(target) || !target.isMoveOperation()) return null;
        arrow = ungroup(syntax, syntax.child(site, data.inputs.first));
        moving = true;
    }
    if (!is<Arrow>(syntax.production(arrow)) || complete(context, arrow)) return null;
    return new ArrowSite(arrow, site, moving);
}

export function waiting(context: Context, target: PartialCall | Overloads, invocation: Invocation, position: uint32): Waiting | null {
    const node = invocation.argument(context.bindings.syntax(), position);
    const number = writtenNumber(context.bindings.syntax(), node);
    if (number !== null) return number;
    if (is<PartialCall>(target) && !context.headers.types().open(target.input(context, position))) return null;
    return waitingArrow(context, node);
}
