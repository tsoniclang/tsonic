import type { Id } from "@base/identity/id";
import { concat, decimal } from "../platform/format.js";
import type { Binding } from "../tree/binding.js";
import type { Tree } from "../tree/tree.js";

export function binding(tree: Tree, id: Id<Binding>): string {
    const capture = tree.bindings.at(id).capture;
    if (capture !== null) {
        const receiver = binding(tree, capture.receiver);
        return concat(concat("(*", receiver), concat(").field", decimal(capture.position)));
    }
    const wanted = tree.bindings.at(id).wanted;
    return concat(wanted === null ? "_v" : wanted, decimal(id.position));
}
