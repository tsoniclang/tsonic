import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import type { Nesting } from "@program/reads/nesting";
import { Binary, Invoke, DefaultValue, Cast, MemberCall, TextCall, Negated, Reference, type Expression } from "../../tree/expression.js";
import { Assign, Cleanup, EndCondition, SelectCase, Else, End, If, Line, type Statement } from "../../tree/statement.js";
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

function before(rows: Statement[], end: uint32): uint32 {
    let i = end;
    while (i !== 0 && is<Line>(rows[i - 1])) i -= 1;
    return i;
}

function copied(row: Statement, input: Expression): uint32 | null {
    if (!is<Assign>(row) || !row.install || !is<Reference>(input) || !input.take) return null;
    const target: borrow<Reference | null> = row.target;
    const read: borrow<Expression> = row.value;
    if (target === null || target.slot !== input.slot || target.fields.count !== 0 || input.fields.count !== 0) return null;
    if (!is<Reference>(read) || !read.retain || read.fields.count !== 0 || read.constant || read.arm !== null) return null;
    if (read.materialize !== null || read.take || read.address || read.descriptor) return null;
    return read.slot;
}

function extend(rows: mut<Statement[]>, at: uint32): void {
    const statement: borrow<Statement> = rows[at];
    if (!is<Assign>(statement) || !is<TextCall>(statement.value)) return;
    const call: borrow<TextCall> = statement.value;
    if (call.replacing === null || call.arguments.count !== 2) return;
    const right = before(rows, at);
    if (right === 0) return;
    const left = before(rows, right - 1);
    if (left === 0) return;
    const prefix = copied(rows[left - 1], call.arguments[0]);
    const suffix = copied(rows[right - 1], call.arguments[1]);
    if (prefix === null || suffix === null || prefix !== call.replacing) return;
    let join = new TextCall("Extend");
    join.arguments.add(new Reference(suffix));
    join.arguments.add(new Reference(prefix));
    clearCopy(rows[left - 1]);
    clearCopy(rows[right - 1]);
    installJoin(rows[at], move(join));
}

function clearCopy(row: mut<Statement>): void {
    if (is<Assign>(row)) row.value = new DefaultValue();
}

function installJoin(row: mut<Statement>, join: owned<TextCall>): void {
    if (is<Assign>(row)) row.value = move(join);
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

// Keep validation at Slice, inside its own failure boundary.
function countedSlice(nesting: Nesting, rows: mut<Statement[]>, next: Assign): boolean {
    if (!is<TextCall>(next.value) || next.value.method !== "ByteCount") return false;
    const result: borrow<Reference | null> = next.target;
    if (result === null || next.install || next.bind || result.fields.count !== 0) return false;
    const arg: borrow<Expression> = next.value.arguments[0];
    const end = before(rows, rows.count);
    if (end === 0 || !is<Reference>(arg) || arg.constant || arg.fields.count !== 0) return false;
    const loan: borrow<Statement> = rows[end - 1];
    if (!is<Assign>(loan) || !loan.bind || !is<Reference>(loan.value)) return false;
    const target: borrow<Reference | null> = loan.target;
    if (target === null || target.slot !== arg.slot || loan.value.fields.count !== 0 || loan.value.constant) return false;
    let at = before(rows, end - 1);
    if (at >= 4 && is<End>(rows[at - 1]) && is<EndCondition>(rows[at - 2]) &&
        is<SelectCase>(rows[at - 3]) && is<Cleanup>(rows[at - 4])) at -= 4;
    if (at === 0) return false;
    const slice: borrow<Statement> = rows[at - 1];
    if (!is<Assign>(slice) || !is<TextCall>(slice.value) || slice.value.method !== "Slice") return false;
    const output: borrow<Reference | null> = slice.target;
    if (output === null || output.slot !== loan.value.slot || output.fields.count !== 0) return false;
    if (!nesting.nests(new Id<Slot>(arg.slot)) || !nesting.nests(new Id<Slot>(output.slot))) return false;
    let call = new TextCall("SliceByteCount");
    for (const input of slice.value.arguments) {
        if (!is<Reference>(input) || input.constant || input.fields.count !== 0) return false;
        call.arguments.add(new Reference(input.slot));
    }
    rows[at - 1] = new Assign(result.slot, move(call));
    return true;
}

export function append(nesting: Nesting, routine: mut<Routine>, item: owned<Assign | If>): void {
    if (routine.outcome === null && is<Assign>(item) && is<MemberCall>(item.value) && item.value.method === "Put") {
        lookup(routine.statements, item.value);
    }
    if (routine.outcome === null && is<Assign>(item) && countedSlice(nesting, routine.statements, item)) return;
    let count = routine.statements.count;
    while (count !== 0 && is<Line>(routine.statements[count - 1])) count -= 1;
    if (count !== 0) {
        if (is<Assign>(item)) {
            replaceText(routine.statements[count - 1], item);
            if (routine.outcome === null) extend(routine.statements, count - 1);
        }
        const slot = fold(nesting, routine.statements[count - 1], item);
        if (slot !== null) routine.omitted.add(slot);
    }
    routine.statements.add(move(item));
}
