import { is, type uint32 } from "../../platform/core.js";
import { Id } from "../../base/identity/id.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { sequenceEntries } from "../../syntax/tokens/declaration-roles.js";
import { Entry, TypeApplication, TypeParameter, TypeSequence } from "../../syntax/nodes/type-syntax.js";
import { typeParameters } from "./inputs.js";

// Iterate declared parameters and nested entries in source order. Start at
// the parameter list and resume one node after the binder just returned.
export function nextBinder(syntax: Syntax, list: NodeId, start: uint32): NodeId | null {
    const end = syntax.subtreeEnd(list);
    for (let index = start; index < end; index += 1) {
        const node = new Id<Node>(index);
        if (is<TypeParameter | Entry>(syntax.production(node))) {
            return node;
        }
    }
    return null;
}

// The bounds of a type parameter are the children behind its name. A constructor entry has a domain after its optional label.
export function boundCount(syntax: Syntax, binder: NodeId): uint32 {
    const data = syntax.production(binder);
    if (is<Entry>(data)) {
        return 1;
    }
    return is<TypeParameter>(data) ? data.bounds.count : 0;
}

export function boundAt(syntax: Syntax, binder: NodeId, slot: uint32): NodeId {
    const data = syntax.production(binder);
    if (is<Entry>(data)) {
        return data.domain.of(binder);
    }
    return syntax.child(binder, is<TypeParameter>(data) ? data.bounds.first + slot : slot);
}

// The list in `F extends typefn<[A, B]>`. Null for every other bound.
export function entriesOf(syntax: Syntax, binder: NodeId): NodeId | null {
    if (boundCount(syntax, binder) !== 1) {
        return null;
    }
    const bound = boundAt(syntax, binder, 0);
    if (!is<TypeApplication>(syntax.production(bound)) || syntax.childCount(bound) < 2) {
        return null;
    }
    const list = syntax.child(bound, 1);
    const data = syntax.production(list);
    return is<TypeSequence>(data) && data.role.same(sequenceEntries) ? list : null;
}

export function defaultOf(syntax: Syntax, binder: NodeId): NodeId | null {
    const data = syntax.production(binder);
    return is<TypeParameter>(data) && data.defaultType !== null ? data.defaultType.of(binder) : null;
}

// How many arguments these type parameters need at least.
export function requiredOf(syntax: Syntax, list: NodeId): uint32 {
    let count = syntax.childCount(list);
    while (count > 0 && defaultOf(syntax, syntax.child(list, count - 1)) !== null) {
        count -= 1;
    }
    return count;
}

// How many arguments each use of this declaration writes at least.
export function requiredCount(syntax: Syntax, declaration: NodeId): uint32 {
    const list = typeParameters(syntax, declaration);
    return list === null ? 0 : requiredOf(syntax, list);
}

export function argumentStart(syntax: Syntax, list: NodeId): uint32 {
    return is<TypeApplication>(syntax.production(list)) ? 1 : 0;
}

// The arguments stand behind the head. A name alone has no children.
export function writtenCount(syntax: Syntax, use: NodeId): uint32 {
    const count = syntax.childCount(use);
    return count === 0 ? 0 : count - 1;
}
