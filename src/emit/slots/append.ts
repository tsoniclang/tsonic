import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Site } from "@program/reads/nesting";
import type { OperationId } from "@core/operations/operation";
import type { Plan } from "./plan.js";
import { Binary, Invoke, Cast, Negated, Reference, type Expression } from "../../tree/expression.js";
import { Assign, If, Line, type Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

// Limit folding to the adjacent read. A named intervening input stays in order.
function replacement(value: Expression, slot: uint32, read: Reference): Reference | null {
    if (!is<Reference>(value) || value.constant || value.slot !== slot || value.fields.count !== 0) return null;
    if (value.lend || value.arm !== null || value.materialize !== null || value.retain || value.take || value.address) return null;
    let result = new Reference(read.slot);
    result.constant = read.constant;
    for (const field of read.fields) result.fields.add(field);
    return move(result);
}

function substitute(value: mut<Expression>, slot: uint32, read: Reference): boolean {
    if (is<Binary>(value)) {
        const left = replacement(value.left, slot, read);
        if (left !== null) { value.left = move(left); return true; }
        const right = replacement(value.right, slot, read);
        if (right === null) return false;
        value.right = move(right);
        return true;
    }
    if (is<Negated>(value)) {
        const part = replacement(value.value, slot, read);
        if (part === null) return false;
        value.value = move(part);
        return true;
    }
    if (is<Cast>(value)) {
        const part = replacement(value.value, slot, read);
        if (part === null) return false;
        value.value = move(part);
        return true;
    }
    return false;
}

function fold(eligible: uint32, previous: Statement, next: mut<Assign | If>): uint32 | null {
    if (!is<Assign>(previous) || previous.install) return null;
    const target: borrow<Reference | null> = previous.target;
    const read: borrow<Expression> = previous.value;
    if (target === null || target.constant || target.fields.count !== 0 || target.address) return null;
    if (!is<Reference>(read) || read.lend || read.arm !== null || read.materialize !== null || read.retain || read.take || read.address) return null;
    const slot = target.slot;
    if (eligible !== slot) return null;
    if (is<If>(next)) {
        const test = replacement(next.test, slot, read);
        if (test === null) return null;
        next.test = move(test);
        return slot;
    }
    // Only a verified single consumer may take over the address. Keep
    // effectful receivers and indexed projections at their original site.
    if (previous.bind && !read.constant && !read.borrowed && !read.descriptor) {
        for (const field of read.fields) if (field.name !== "f") return null;
        const dest: borrow<Reference | null> = next.target;
        if (!next.bind && dest !== null) {
            const place = replacement(dest, slot, read);
            if (place !== null) { next.target = move(place); return slot; }
        }
        if (is<Invoke>(next.value)) {
            for (let i: uint32 = 0; i < next.value.arguments.count; i += 1) {
                if (next.value.modes[i] === "") continue;
                const input = replacement(next.value.arguments[i], slot, read);
                if (input !== null) { next.value.arguments[i] = move(input); return slot; }
            }
        }
    }
    if (next.install || (next.bind && !previous.bind)) return null;
    const copy = replacement(next.value, slot, read);
    if (copy !== null) { next.value = move(copy); return slot; }
    return substitute(next.value, slot, read) ? slot : null;
}


// A placement is keyed by the exact consumer and use order. Line directives
// do not consume values. Other statements still separate the two operations.
export function append(plan: Plan, id: OperationId, routine: mut<Routine>, item: owned<Assign | If>): void {
    const uses = plan.code.uses(id);
    let count = routine.statements.count;
    while (count !== 0 && is<Line>(routine.statements[count - 1])) count -= 1;
    for (let i: uint32 = 0; count !== 0 && i < uses.count; i += 1) {
        const use = plan.code.use(plan.code.at(uses, i));
        const slot = use.subject;
        if (!is<Id<Slot>>(slot)) continue;
        const answer = plan.nesting.at(new Site(id, use.order));
        if (answer === null || !answer.here) continue;
        const replaced = fold(slot.position, routine.statements[count - 1], item);
        if (replaced === null) continue;
        routine.omitted.add(replaced);
        break;
    }
    routine.statements.add(move(item));
}
