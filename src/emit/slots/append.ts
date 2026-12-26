import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import type { Nesting } from "@program/reads/nesting";
import { Binary, Cast, MemberCall, TextCall, Negated, Reference, type Expression } from "../../tree/expression.js";
import { Assign, Else, End, If, Line, type Statement } from "../../tree/statement.js";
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

function fold(nesting: Nesting, previous: Statement, next: mut<Assign | If>): uint32 | null {
    if (!is<Assign>(previous) || previous.install) return null;
    const target: borrow<Reference | null> = previous.target;
    const read: borrow<Expression> = previous.value;
    if (target === null || target.constant || target.fields.count !== 0 || target.address) return null;
    if (!is<Reference>(read) || read.lend || read.arm !== null || read.materialize !== null || read.retain || read.take || read.address) return null;
    const slot = target.slot;
    if (!nesting.nests(new Id<Slot>(slot))) return null;
    if (is<If>(next)) {
        const test = replacement(next.test, slot, read);
        if (test === null) return null;
        next.test = move(test);
        return slot;
    }
    if (next.bind || next.install) return null;
    const copy = replacement(next.value, slot, read);
    if (copy !== null) { next.value = move(copy); return slot; }
    return substitute(next.value, slot, read) ? slot : null;
}

// The next statement installs this join. All parts have been evaluated
// before Concat runs. Only a bare slot can be addressed without effects.
function replaceText(previous: mut<Statement>, next: Assign): void {
    if (!is<Assign>(previous) || !previous.install || !next.install) return;
    const result: borrow<Reference | null> = previous.target;
    const target: borrow<Reference | null> = next.target;
    const read: borrow<Expression> = next.value;
    if (result === null || target === null || !is<Reference>(read)) return;
    if (result.fields.count !== 0 || target.fields.count !== 0 || read.fields.count !== 0) return;
    if (target.constant || target.address || target.descriptor || target.borrowed) return;
    if (!read.take || read.constant || read.slot !== result.slot || target.slot === result.slot) return;
    if (is<TextCall>(previous.value) && previous.value.method === "Concat") {
        previous.value.replacing = target.slot;
    }
}

// Offer the last straight-line Get link to a Put. The runtime checks the
// current key and entry. No reference into table storage survives the read.
function lookup(rows: mut<Statement[]>, put: mut<MemberCall>): void {
    let depth: uint32 = 0;
    let index = rows.count;
    while (index !== 0) {
        index -= 1;
        const row: borrow<Statement> = rows[index];
        if (is<Line>(row)) continue;
        if (is<End>(row)) { depth += 1; continue; }
        if (is<If>(row) && depth !== 0) { depth -= 1; continue; }
        if (is<Else>(row) && depth !== 0) continue;
        if (!is<Assign>(row)) return;
        if (!is<MemberCall>(row.value)) continue;
        if (depth !== 0 || row.install || row.value.method !== "Get") return;
        setLookup(rows[index], index);
        put.lookup = index;
        return;
    }
}

function setLookup(row: mut<Statement>, index: uint32): void {
    if (is<Assign>(row) && is<MemberCall>(row.value)) row.value.lookup = index;
}

export function append(nesting: Nesting, routine: mut<Routine>, item: owned<Assign | If>): void {
    if (routine.outcome === null && is<Assign>(item) && is<MemberCall>(item.value) && item.value.method === "Put") {
        lookup(routine.statements, item.value);
    }
    let count = routine.statements.count;
    while (count !== 0 && is<Line>(routine.statements[count - 1])) count -= 1;
    if (count !== 0) {
        if (is<Assign>(item)) replaceText(routine.statements[count - 1], item);
        const slot = fold(nesting, routine.statements[count - 1], item);
        if (slot !== null) routine.omitted.add(slot);
    }
    routine.statements.add(move(item));
}
