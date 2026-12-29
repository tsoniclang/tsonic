import { Site, type Original } from "@program/reads/nesting";
import type { Verified } from "@core/bodies/verified";
import { Copy, Borrow } from "@core/operations/transfer";
import { placeValue } from "../values/place.js";
import { Variable, type Routine } from "../../tree/routine.js";
import type { Plan } from "./plan.js";
import { Reference } from "../../tree/expression.js";
import type { Assign } from "../../tree/statement.js";

// A forwarding read can use the same CLR reference. An intermediate
// owning conversion or a stored binding still needs its own representation.
function projected(plan: Plan, source: Original): boolean {
    for (let i: uint32 = 0; i < source.via.count; i += 1) {
        const id = plan.nesting.via(source.via, i);
        if (!is<Borrow>(plan.code.body.row(id).operation)) {
            return false;
        }
    }
    return true;
}

// Only a published Original can replace a stored copy by a projected read.
// A stored activation writes the reference as an Address into its stable block.
export function lendReads(plan: Plan, routine: mut<Routine>): void {
    const code: borrow<Verified> = plan.code;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const uses = code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            const answer = plan.nesting.at(new Site(id, use.order));
            if (answer === null) {
                continue;
            }
            const source = answer.original;
            if (source === null || !projected(plan, source) || plan.prefixes.empty.contains(source.copy.position)) {
                continue;
            }
            const op = code.body.row(source.copy).operation;
            if (!is<Copy>(op)) {
                throw new Error("Original must name a copy");
            }
            const index = op.result.position;
            const slot = routine.slots[index];
            if (!slot.type.storage() && slot.type.keyword !== "global::Tsonic.Runtime.Text") {
                continue;
            }
            const place = placeValue(plan.shapes, code.body, source.place);
            if (place === null || place.descriptor || place.constant) {
                continue;
            }
            routine.slots[index] = new Variable(slot.type, slot.type.interior ? "ref " : "in ", slot.scope);
            routine.lent.insert(index);
        }
    }
}

export function bindRead(item: mut<Assign>, routine: Routine): void {
    const target: borrow<Reference | null> = item.target;
    if (target === null || !routine.lent.contains(target.slot)) {
        return;
    }
    if (!is<Reference>(item.value)) {
        throw new Error("Expected a projected value");
    }
    item.value.retain = false;
    item.value.take = false;
    item.bind = true;
    item.install = false;
}
