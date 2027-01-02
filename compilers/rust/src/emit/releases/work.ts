import { is } from "@platform/core";
import { NativeWork, VisitWork, OptionalWork, UnboxWork, RangeWork } from "../../tree/work.js";
import type { EndWork } from "../../tree/work.js";
import type { mut, uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { type Queue, Work } from "../../tree/work.js";

// Schedule by the emitted representation of this particular field.
// Retain the iterator (including its allocation) until the final child ends.
export function job(tree: mut<Tree>, group: Queue, type: Type, action: EndWork): uint32 {
    const inner = type.inner;
    if (is<VisitWork>(action) && inner !== null) {
        const element = tree.types.at(inner);
        const extent = type.extent;
        if (extent !== null && !is<string>(extent) && extent === 0) {
            return tree.queues.add(new Work(group, type, new NativeWork()));
        }
        if (type.name === "Vec" || type.extent !== null) {
            const next = job(tree, group, element, action);
            return tree.queues.add(new Work(group, type, new RangeWork(next)));
        }
        if (
            type.name === "Option" ||
            type.name === "tsonic_runtime::machine::Block" ||
            type.name === "tsonic_runtime::Block" ||
            type.name === "std::cell::UnsafeCell"
        ) {
            const next = job(tree, group, element, action);
            return tree.queues.add(
                new Work(group, type, type.name === "Option" ? new OptionalWork(next) : new UnboxWork(next)),
            );
        }
    }
    return tree.queues.add(new Work(group, type, action));
}
