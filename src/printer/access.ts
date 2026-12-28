import type { Id } from "@base/identity/id";
import { is } from "@platform/core";
import { Address, Cloned, Common, Element, type Expression, Extract, Field, Lent, Load, Matches, Method, Payload, Receiver, Remap, Variable } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";

// A place must stay a place through its final field, borrow or store.
// Wrapping only the dereference in a block would move the owner.
export function rawPlace(tree: Tree, id: Id<Expression>): boolean {
    const row = tree.expressions.at(id);
    if (is<Load>(row)) {
        if (row.boxed) return rawPlace(tree, row.pointer);
        const base = tree.expressions.at(row.pointer);
        return !is<Variable>(base) || !tree.reference(base.name);
    }
    if (is<Field>(row)) return rawPlace(tree, row.object);
    if (is<Lent>(row)) return rawPlace(tree, row.value);
    if (is<Variable>(row)) {
        const capture = tree.bindings.at(row.name).capture;
        return capture !== null && !tree.reference(capture.receiver);
    }
    if (is<Receiver>(row)) return row.step;
    if (is<Extract>(row)) return !row.consume;
    if (is<Element>(row)) return rawPlace(tree, row.list);
    return is<Common>(row) || is<Payload>(row);
}

export function scope(tree: Tree, id: Id<Expression>): boolean {
    const row = tree.expressions.at(id);
    if (is<Address>(row)) {
        const place = tree.expressions.at(row.place);
        if (!row.reference && is<Load>(place) && !place.boxed) return rawPlace(tree, place.pointer);
        return rawPlace(tree, row.place);
    }
    if (is<Cloned>(row)) return rawPlace(tree, row.value);
    if (is<Matches>(row)) return rawPlace(tree, row.value);
    if (is<Method>(row)) return rawPlace(tree, row.value);
    if (is<Remap>(row)) return rawPlace(tree, row.value);
    return rawPlace(tree, id);
}

// Reuse a raw pointer without changing the type or lifetime of a Rust
// reference. A captured or manually stored value still needs a projection.
export function forwarded(tree: Tree, id: Id<Expression>): Id<Expression> | null {
    const address = tree.expressions.at(id);
    if (!is<Address>(address) || address.reference) return null;
    const place = tree.expressions.at(address.place);
    if (!is<Load>(place) || place.boxed) return null;
    const pointer = tree.expressions.at(place.pointer);
    if (!is<Variable>(pointer) || tree.reference(pointer.name)) return null;
    const binding = tree.bindings.at(pointer.name);
    if (binding.manual || binding.capture !== null) return null;
    return place.pointer;
}
