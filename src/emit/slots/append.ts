import { whole } from "@program/reads/slot-access";
import { Id } from "@base/identity/id";
import { isLocal, isResult, isTemporary, type Slot } from "@core/storage/slot";
import { useTake, usePut } from "@core/bodies/verified";
import { Site } from "@program/reads/nesting";
import type { OperationId } from "@core/operations/operation";
import type { Plan } from "./plan.js";
import { Aggregate, Binary, Invoke, Cast, Negated, Reference, NumericCall, MemberCall, CollectionCall, TextCall, type Operand, type Expression } from "../../tree/expression.js";
import { Assign, If, Line, Try, type Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

export function location(plan: Plan, id: OperationId): Line {
    const site = plan.program.site(plan.code.body.row(id).origin);
    const module = plan.program.module(site.module);
    if (module.language()) return new Line("", 1, 1, id.position);
    const root = plan.sourceRoot;
    const path = root.isEmpty ? "" : module.path.startsWith("/") ? module.path : root + module.path;
    const position = plan.program.position(site.module, site.start);
    return new Line(path, position.line + 1, position.column + 1, id.position);
}

// A site belongs to a check, never a call that only propagates a fault.
function checks(value: Expression): boolean {
    if (is<Cast>(value)) return value.exact;
    if (is<Binary>(value)) return value.exact || value.position;
    if (is<NumericCall>(value)) return value.method.name !== "Pow";
    if (is<CollectionCall>(value)) {
        const name = value.method;
        return value.owner === "Bounds" || name === "Exchange" || name === "Remove" ||
            name === "DiscardAt" || (name === "Part" && value.arguments.count !== 0);
    }
    if (is<MemberCall>(value)) {
        const name = value.method;
        return name === "Require" || name === "Lock" || name === "Group" || name === "First" || name === "Last";
    }
    if (!is<TextCall>(value)) return false;
    const name = value.method;
    if (name === "Find") return value.arguments.count === 3;
    if (value.owner === "Pattern") return name === "Create";
    return name === "Slice" || name === "SliceByteCount" || name === "Offset16" || name === "Split" || name === "ReplaceAll";
}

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


// Only physical transfers can be placed inside a call's failure guard.
// Every other input is already a checked value. No conversion or receiver
// operation can fail between producing the owner and handing it over.
function handoff(previous: Statement, slot: uint32, next: mut<Expression>): boolean {
    if (!is<Assign>(previous) || !previous.install || previous.bind || previous.collect) return false;
    const target: borrow<Reference | null> = previous.target;
    if (target === null || target.constant || target.slot !== slot || target.fields.count !== 0) return false;
    const read: borrow<Expression> = previous.value;
    if (!is<Reference>(read) || read.take === read.retain || read.lend || read.address ||
        read.materialize !== null || read.arm !== null || read.descriptor) return false;
    if (is<Aggregate>(next)) {
        if (next.armIndex === null || next.armIndex === 0 || next.items.count !== 1) return false;
        const item = consuming(next.items[0], slot, read);
        if (item === null) return false;
        next.items[0] = move(item);
        return true;
    }
    if (is<Invoke>(next) && next.callee === null) return argumentsAt(next.arguments, next.modes, slot, read);
    if (is<CollectionCall>(next)) return argumentsAt(next.arguments, null, slot, read);
    if (is<MemberCall>(next) && next.receiver.fields.count === 0) return argumentsAt(next.arguments, null, slot, read);
    return false;
}

function argumentsAt(inputs: mut<Operand[]>, modes: string[] | null, slot: uint32, read: Reference): boolean {
    for (const input of inputs) {
        if (is<Reference>(input) && (input.materialize !== null || input.retain || input.fields.count !== 0)) return false;
    }
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        if (modes !== null && modes[i] !== "") continue;
        const item = consuming(inputs[i], slot, read);
        if (item === null) continue;
        inputs[i] = move(item);
        return true;
    }
    return false;
}

function consuming(value: Expression, slot: uint32, read: Reference): Reference | null {
    if (!is<Reference>(value) || value.constant || value.slot !== slot || value.fields.count !== 0 || !value.take) return null;
    if (value.lend || value.arm !== null || value.materialize !== null || value.retain || value.address || value.descriptor) return null;
    let result = new Reference(read.slot);
    result.constant = read.constant;
    result.borrowed = read.borrowed;
    result.retain = read.retain;
    result.take = read.take;
    for (const field of read.fields) result.fields.add(field);
    return move(result);
}

function retarget(previous: mut<Statement>, slot: uint32, dest: uint32, result: boolean): boolean {
    if (!is<Assign>(previous) || !previous.install || previous.bind || previous.collect) return false;
    const target: borrow<Reference | null> = previous.target;
    if (target === null || target.constant || target.slot !== slot || target.fields.count !== 0) return false;
    previous.install = result;
    previous.target = new Reference(dest);
    return true;
}

// FirstStore provides an empty home. Results keep their protection through
// return and loss. A local is initialized at the original producer site.
export function forwardStore(plan: Plan, id: OperationId, routine: mut<Routine>, store: Assign): boolean {
    const dest: borrow<Reference | null> = store.target;
    const input: borrow<Expression> = store.value;
    if (dest === null || dest.constant || dest.fields.count !== 0 || !store.install || store.bind || routine.outcome !== null) return false;
    if (!is<Reference>(input) || input.constant || input.fields.count !== 0 || !input.take) return false;
    if (routine.statements.count === 0) return false;
    const from = new Id<Slot>(input.slot);
    const source = plan.code.body.slot(from);
    const result = plan.code.body.slot(new Id<Slot>(dest.slot));
    if (!isTemporary(source) || !source.content.owned() || !result.content.owned() || !source.type.same(result.type)) return false;
    const target = routine.slots[dest.slot];
    if (!isResult(result) && (!isLocal(result) || !target.storage(result.scope.position))) return false;
    const uses = plan.code.uses(id);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = plan.code.use(plan.code.at(uses, i));
        const slot = whole(plan.code.body, use.subject);
        if (slot === null || !slot.same(from) || !use.action.same(useTake)) continue;
        const site = plan.nesting.at(new Site(id, use.order));
        if (site === null || !site.here) return false;
        let previous = routine.statements.count;
        while (previous !== 0 && is<Line>(routine.statements[previous - 1])) previous -= 1;
        if (previous === 0) return false;
        if (!retarget(routine.statements[previous - 1], input.slot, dest.slot, isResult(result))) return false;
        routine.omitted.add(input.slot);
        return true;
    }
    return false;
}

// A placement is keyed by the exact consumer and use order. Line directives
// do not consume values. Other statements still separate the two operations.
export function append(plan: Plan, id: OperationId, routine: mut<Routine>, item: owned<Assign | If>): void {
    if (is<If>(item)) item.operation = id.position;
    if (is<Assign>(item) && is<Invoke>(item.value)) item.value.operation = id.position;
    if (is<Assign>(item) && checks(item.value)) {
        item.site = routine.sites.count;
        routine.sites.add(location(plan, id));
    }
    const uses = plan.code.uses(id);
    let count = routine.statements.count;
    while (count !== 0 && is<Line>(routine.statements[count - 1])) count -= 1;
    for (let i: uint32 = 0; count !== 0 && i < uses.count; i += 1) {
        const use = plan.code.use(plan.code.at(uses, i));
        if (use.action.same(usePut)) continue;
        const slot = whole(plan.code.body, use.subject);
        if (slot === null) continue;
        const answer = plan.nesting.at(new Site(id, use.order));
        if (answer === null || !answer.here) continue;
        if (use.action.same(useTake) && routine.outcome === null && is<Assign>(item) && isTemporary(plan.code.body.slot(slot))) {
            let before = count;
            const guard: borrow<Statement> = routine.statements[before - 1];
            if (is<Try>(guard) && guard.operation !== null && guard.operation === id.position) before -= 1;
            if (before !== 0 && handoff(routine.statements[before - 1], slot.position, item.value)) {
                routine.omitted.add(slot.position);
                break;
            }
        }
        const replaced = fold(slot.position, routine.statements[count - 1], item);
        if (replaced === null) continue;
        routine.omitted.add(replaced);
        break;
    }
    routine.statements.add(move(item));
}
