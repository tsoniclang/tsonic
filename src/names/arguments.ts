import { is, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { TypeParameter } from "../syntax/type-syntax.js";
import { typeParameters } from "./inputs.js";

// The bounds are the children behind the name.
export function boundCount(syntax: Syntax, binder: NodeId): uint32 {
    const data = syntax.production(binder);
    return is<TypeParameter>(data) ? data.bounds.count : 0;
}

export function defaultOf(syntax: Syntax, binder: NodeId): NodeId | null {
    const data = syntax.production(binder);
    return is<TypeParameter>(data) && data.defaultType !== null ? data.defaultType.of(binder) : null;
}

// How many arguments these type parameters need at least.
export function requiredOf(syntax: Syntax, list: NodeId): uint32 {
    let count = syntax.childCount(list);
    while (count > 0 && defaultOf(syntax, syntax.child(list, count - 1)) !== null) count -= 1;
    return count;
}

// How many arguments each use of this declaration writes at least.
export function requiredCount(syntax: Syntax, declaration: NodeId): uint32 {
    const list = typeParameters(syntax, declaration);
    return list === null ? 0 : requiredOf(syntax, list);
}

// The arguments stand behind the head. A name alone has no children.
export function writtenCount(syntax: Syntax, use: NodeId): uint32 {
    const count = syntax.childCount(use);
    return count === 0 ? 0 : count - 1;
}
