import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import type { SlotAccess } from "@program/reads/slot-access";
import { Literal, Aggregate, ArmTest, Binary, Cast, CollectionCall, AtomicAccess, CreateHandle, Environment, type Expression, Invoke, MemberCall, Negated, NumericCall, OptionalElement, Reference, TextCall, View, Widening } from "../../tree/expression.js";
import { Extend, BeginScan, Scan, RequestItem, Line, Assign, If, Park, Raise, ReleaseValue, Return, type Statement, closesBlock, opensBlock } from "../../tree/statement.js";
import type { Routine, Variable } from "../../tree/routine.js";

// A verified single definition dominates its reads. The C# block containing
// it must also contain all of them, including uses inserted for cleanup.
function read(last: mut<Map<uint32, uint32>>, index: uint32, value: Expression): void {
    if (is<Reference>(value)) {
        if (!value.constant) last.set(value.slot, index);
    } else if (is<Aggregate>(value)) {
        for (const item of value.items) read(last, index, item);
    } else if (is<Binary | NumericCall>(value)) {
        read(last, index, value.left);
        read(last, index, value.right);
    } else if (is<Cast | Negated | CreateHandle>(value)) read(last, index, value.value);
    else if (is<ArmTest | Widening>(value)) read(last, index, value.source);
    else if (is<View | OptionalElement>(value)) last.set(value.source, index);
    else if (is<Environment>(value)) {
        for (const capture of value.captures) last.set(capture.source, index);
    } else if (is<AtomicAccess>(value)) {
        read(last, index, value.receiver);
        if (value.expected !== null) read(last, index, value.expected);
        if (value.desired !== null) read(last, index, value.desired);
    } else if (is<Invoke | CollectionCall | TextCall | MemberCall>(value)) {
        if (is<MemberCall>(value)) read(last, index, value.receiver);
        if (is<CollectionCall>(value) && value.slot !== null) last.set(value.slot, index);
        if (is<Invoke>(value) && value.callee !== null) read(last, index, value.callee);
        for (const arg of value.arguments) read(last, index, arg);
    }
}

function uses(last: mut<Map<uint32, uint32>>, index: uint32, item: Statement): void {
    if (is<Assign>(item)) {
        // Count the binding itself. Even without a later read its producer
        // can call, mutate or throw. Only a slot absent from the tree is dead.
        if (item.target !== null) read(last, index, item.target);
        read(last, index, item.value);
    } else if (is<Extend>(item)) {
        read(last, index, item.prefix);
        read(last, index, item.held);
    } else if (is<If>(item)) read(last, index, item.test);
    else if (is<ReleaseValue>(item)) read(last, index, item.place);
    else if (is<Park>(item) && item.item !== null) read(last, index, item.item);
    else if (is<Return>(item) && item.slot !== null) last.set(item.slot, index);
    else if (is<Raise>(item)) last.set(item.slot, index);
    else if (is<BeginScan | Scan>(item)) last.set(item.source, index);
    else if (is<RequestItem>(item)) last.set(item.cursor, index);
}

function local(row: Routine, slot: uint32): boolean {
    const variable: borrow<Variable> = row.slots[slot];
    if (variable.mode === "" || variable.captured) return false;
    for (const input of row.inputs) if (input === slot) return false;
    return true;
}

// A forwarding binding, return or literal store consumes the address
// exactly once. Keep the producer at the same evaluation point. This also
// avoids narrowing a branch result to a scoped local inside that branch.
function forwards(item: Statement, slot: uint32, address: boolean): boolean {
    if (is<Return>(item)) return address && item.slot !== null && item.slot === slot;
    if (!is<Assign>(item) || item.install) return false;
    const target: borrow<Reference | null> = item.target;
    if (target === null || target.address || target.constant || target.fields.count !== 0) return false;
    if (!item.bind) return target.slot === slot && is<Literal>(item.value);
    const value: borrow<Expression> = item.value;
    if (!is<Reference>(value) || value.slot !== slot || value.constant) return false;
    for (const member of value.fields) if (member.name !== "f") return false;
    return !value.take && !value.retain && !value.lend && value.arm === null && value.materialize === null;
}

function direct(row: mut<Routine>, index: uint32, slot: uint32, end: uint32): boolean {
    let next = index + 1;
    // An adjacent projection may already have been folded by append.
    // Its suppressed definition has no evaluation or lifetime of its own.
    while (next < end) {
        const item: borrow<Statement> = row.statements[next];
        if (is<Assign>(item) && item.target !== null && !item.target.constant) {
            if (!row.omitted.has(item.target.slot)) return false;
        } else if (!is<Line>(item)) return false;
        next += 1;
    }
    if (next !== end || !forwards(row.statements[next], slot, row.result.address)) return false;
    row.directPlaces.set(slot, index);
    row.omitted.add(slot);
    return true;
}

export function places(access: SlotAccess, row: mut<Routine>): void {
    let needed = false;
    for (let i: uint32 = 0; i < row.slots.count; i += 1) {
        if (local(row, i)) { needed = true; break; }
    }
    if (!needed) return;
    let ends: uint32[] = [row.statements.count];
    let last = new Map<uint32, uint32>();
    // One checked store can have several physical sites in different
    // finalizer arms. Only a single CLR declaration may introduce the name.
    let definitions = new Set<uint32>();
    let split = new Set<uint32>();
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Assign>(item) && item.target !== null && !item.target.constant) {
            const slot = item.target.slot;
            if (row.omitted.has(slot)) continue;
            if (item.bind && local(row, slot)) {
                if (definitions.has(slot)) split.add(slot);
                else definitions.add(slot);
            }
        }
        uses(last, i, item);
    }
    for (let slot: uint32 = 0; slot < row.slots.count; slot += 1) {
        if (!local(row, slot) || last.has(slot)) continue;
        const id = new Id<Slot>(slot);
        if (access.kept.at(id) === 0 && access.reads.at(id) === 0) row.omitted.add(slot);
    }
    let index = row.statements.count;
    while (index !== 0) {
        index -= 1;
        const step: borrow<Statement> = row.statements[index];
        if (opensBlock(step)) ends.pop();
        if (closesBlock(step)) ends.add(index);
        if (!is<Assign>(step) || !step.bind || step.target === null) continue;
        const slot = step.target.slot;
        const id = new Id<Slot>(slot);
        if (!definitions.has(slot) || split.has(slot) || access.writes.at(id) !== 1) continue;
        const end = last.get(slot);
        if (end === null || end >= ends[ends.count - 1]) continue;
        // A write through a returned place keeps its address. It is not a read.
        // Fuse only an adjacent literal store with no other emitted use.
        const consumer: borrow<Statement> = row.statements[end];
        const store = access.reads.at(id) === 0 && is<Assign>(consumer) && !consumer.bind;
        if (row.outcome === null && (store || access.sole(id)) && direct(row, index, slot, end)) continue;
        row.atBinding.add(slot);
    }
}
