import type { mut, uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { type Queue, Work } from "../../tree/work.js";

// Schedule by the emitted representation of this particular field.
// Retain the iterator (including its allocation) until the final child ends.
export function job(tree: mut<Tree>, group: Queue, type: Type, action: string): uint32 {
    const inner = type.inner;
    if (action === "visit" && inner !== null) {
        const element = tree.types.at(inner);
        const extent = type.extent;
        if (extent !== null && extent === 0) {
            return tree.queues.add(new Work(group, type, "native", null));
        }
        if (type.name === "Vec" || type.extent !== null) {
            const next = job(tree, group, element, action);
            return tree.queues.add(new Work(group, type, "range", next));
        }
        if (type.name === "Option" || type.name === "tsonic_runtime::Block" || type.name === "std::cell::UnsafeCell") {
            const next = job(tree, group, element, action);
            return tree.queues.add(new Work(group, type, type.name === "Option" ? "some" : "unbox", next));
        }
    }
    return tree.queues.add(new Work(group, type, action, null));
}
