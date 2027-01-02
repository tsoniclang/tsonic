// The end of an arrow ends its captures, the last one first.
import { rowAt, rowCount } from "@platform/list";
import type { Layout } from "../../layout/layout.js";
import type { Scopes } from "../../layout/scopes.js";
import { Reference } from "../../tree/expression.js";
import { Routine } from "../../tree/routine.js";
import { Type } from "../../tree/type.js";
import { endPart, Ending, EndStack } from "./step.js";

export function environmentEnd(layout: Layout, scopes: mut<Scopes>, arrow: Routine): Routine | null {
    let steps = new EndStack(layout, scopes);
    const body = layout.shapes.body(arrow.method);
    let end = new Routine(arrow.method, new Type(arrow.base));
    // The object of the arrow is an entry of the stack, and so can be each of its captures.
    end.stepped = true;
    for (const slot of arrow.captures) {
        end.variables.push(arrow.variables[slot]);
    }
    let i = rowCount(body.signature.captures);
    while (i !== 0) {
        i -= 1;
        const field = body.binding(rowAt(body.signature.captures, i));
        if (!field.mode.owned()) {
            continue;
        }
        const slot = end.variables[i].type;
        const open = layout.shapes.program.types.open(field.type);
        if (open ? !slot.storage() : !layout.releasing.has(field.type)) {
            continue;
        }
        if (slot.called) {
            end.executor = layout.executor;
        }
        const fails = open || layout.releasing.throws(field.type);
        end.collecting = end.collecting || fails;
        endPart(steps, new Ending(slot, field.type, fails), new Reference(i), end);
    }
    return end.statements.len() === 0 ? null : move(end);
}
