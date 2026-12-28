import { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { OperationRow } from "@core/operations/operation";
import { LoopStep } from "@core/bodies/release";
import { type Slot, isTemporary } from "@core/storage/slot";
import { guard } from "@program/reads/guard";
import type { SlotAccess } from "@program/reads/slot-access";
import type { Plan } from "../slots/plan.js";
import { ArmTest, Binary, type Expression, Literal, type Operand, Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { Assign, Case, Else, End, Goto, If, Label, Line, Raise, Repeat, Return, Skip, type Statement,
    Switch, Unreachable, loopTest, loopStep, loopDone, opensBlock, closesBlock } from "../../tree/statement.js";

function next(row: Routine, position: uint32): uint32 {
    let i = position;
    while (i < row.statements.count) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Line>(item)) { i += 1; continue; }
        if (!is<Assign>(item) || item.target === null || item.target.constant || !row.omitted.has(item.target.slot) ||
            (!item.bind && row.directPlaces.has(item.target.slot))) break;
        i += 1;
    }
    return i;
}

function plain(x: Reference): boolean {
    return !x.constant && x.fields.count === 0 && !x.address && !x.retain && !x.take && !x.lend &&
        x.materialize === null && x.arm === null;
}

function once(plan: Plan, access: SlotAccess, id: uint32): boolean {
    const slot = new Id<Slot>(id);
    return isTemporary(plan.code.body.slot(slot)) && access.writes.at(slot) === 1 &&
        access.sole(slot);
}

function target(item: Assign): uint32 | null {
    const dest: borrow<Reference | null> = item.target;
    if (dest === null || item.install || item.bind || item.collect || item.site !== null || !plain(dest)) return null;
    return dest.slot;
}

function predicate(item: Statement, slot: uint32): boolean {
    return is<If>(item) && is<Reference>(item.test) && plain(item.test) && item.test.slot === slot;
}

function comparison(value: Expression): boolean {
    if (!is<Binary>(value) || value.text || value.exact || value.position || value.cast !== null) return false;
    const op = value.operator;
    return op === "==" || op === "!=" || op === "<" || op === "<=" || op === ">" || op === ">=";
}

function integral(type: string): boolean {
    return type === "int" || type === "uint" || type === "short" || type === "ushort" ||
        type === "long" || type === "ulong" || type === "byte" || type === "sbyte";
}

// Match braces once after the checked edge actions have been inserted.
function boundaries(row: Routine): Map<uint32, uint32> {
    let ends = new Map<uint32, uint32>();
    let stack: uint32[] = [];
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (closesBlock(item) && stack.count !== 0) {
            ends.set(stack[stack.count - 1], i);
            stack.pop();
        }
        if (opensBlock(item)) stack.add(i);
    }
    return move(ends);
}

class Match implements ImplicitlyCopyable {
    readonly key: Literal;
    readonly slot: uint32;
    readonly subject: uint32;

    constructor(key: Literal, slot: uint32, subject: uint32) {
        this.key = key;
        this.slot = slot;
        this.subject = subject;
    }
}

class Arm implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly test: uint32;
    readonly other: uint32;
    readonly end: uint32;
    readonly match: Match;

    constructor(start: uint32, test: uint32, other: uint32, end: uint32, match: Match) {
        this.start = start;
        this.test = test;
        this.other = other;
        this.end = end;
        this.match = match;
    }
}

function leaves(row: Routine, stop: uint32): boolean {
    let i = stop;
    while (i !== 0 && is<Line>(row.statements[i - 1])) i -= 1;
    return i !== 0 && is<Return | Raise | Goto | Unreachable>(row.statements[i - 1]);
}

function arm(plan: Plan, access: SlotAccess, ends: Map<uint32, uint32>, row: Routine, start: uint32): Arm | null {
    if (start >= row.statements.count) return null;
    const item: borrow<Statement> = row.statements[start];
    if (!is<Assign>(item) || !is<Binary>(item.value) || !comparison(item.value)) return null;
    const test: borrow<Binary> = item.value;
    if (test.operator !== "==" || !is<Reference>(test.left) || !plain(test.left) || !is<Literal>(test.right)) return null;
    const subject = test.left.slot;
    const input = row.slots[subject];
    if (!integral(input.type.keyword) || input.type.keyword !== test.right.type.keyword ||
        input.captured || !input.mode.isEmpty || row.kept.has(subject)) return null;
    const slot = target(item);
    if (slot === null || !once(plan, access, slot)) return null;
    const at = next(row, start + 1);
    const other = ends.get(at);
    if (other === null || !is<Else>(row.statements[other]) || !predicate(row.statements[at], slot)) return null;
    const end = ends.get(other);
    if (end === null || !is<End>(row.statements[end]) || !leaves(row, other)) return null;
    return new Arm(start, at, other, end, new Match(test.right, slot, subject));
}

function ladder(plan: Plan, access: SlotAccess, ends: Map<uint32, uint32>, row: mut<Routine>, start: uint32): void {
    const first = arm(plan, access, ends, row, start);
    if (first === null) return;
    let arms: Arm[] = [first];
    let keys = new Set<string>();
    keys.add(`${first.match.key.high}_${first.match.key.low}`);
    let at = next(row, first.other + 1);
    while (true) {
        const current = arm(plan, access, ends, row, at);
        if (current === null) break;
        if (arms.count !== 0) {
            const previous = arms[arms.count - 1];
            if (current.match.subject !== previous.match.subject) break;
            const after = next(row, current.end + 1);
            if (after !== previous.end && !(after < previous.end && is<Unreachable>(row.statements[after]) &&
                next(row, after + 1) === previous.end)) break;
        }
        if (!keys.add(`${current.match.key.high}_${current.match.key.low}`)) break;
        arms.add(current);
        at = next(row, current.other + 1);
    }
    if (arms.count < 2 || !leaves(row, arms[arms.count - 1].end)) return;
    for (let n: uint32 = 0; n < arms.count; n += 1) {
        const part = arms[n];
        row.omitted.add(part.match.slot);
        row.statements[part.start] = n === 0 ? new Switch(part.match.subject) : new Skip();
        row.statements[part.test] = new Case(part.match.key);
        row.statements[part.other] = n + 1 === arms.count ? new Case(null) : new End();
        if (n !== 0) {
            const after = next(row, part.end + 1);
            if (after < arms[n - 1].end) row.statements[after] = new Skip();
        }
        if (n + 2 < arms.count) row.statements[part.end] = new Skip();
    }
}

function known(item: Statement): boolean | null {
    if (!is<If>(item)) return null;
    if (is<Literal>(item.test) && item.test.type.keyword === "bool") return item.test.low !== 0;
    if (is<ArmTest>(item.test) && item.test.tags.count === 0) return false;
    return null;
}

function select(row: mut<Routine>, at: uint32, ends: Map<uint32, uint32>, answer: boolean): void {
    const middle = ends.get(at);
    if (middle === null) return;
    const other = is<Else>(row.statements[middle]);
    const stop = other ? ends.get(middle) : middle;
    if (stop === null || !is<End>(row.statements[stop])) return;
    row.statements[at] = new Skip();
    row.statements[middle] = new Skip();
    row.statements[stop] = new Skip();
    const first = answer ? middle : at;
    const last = answer ? stop : middle;
    for (let i = first + 1; i < last; i += 1) row.statements[i] = new Skip();
}

function input(row: Routine, value: Operand, dest: uint32 | null, source: uint32): Operand | null {
    if (is<Literal>(value)) return value;
    if (!is<Reference>(value) || !plain(value)) return null;
    const slot = dest !== null && value.slot === dest ? source : value.slot;
    if (!row.slots[slot].type.scalar || row.slots[slot].captured || row.directPlaces.has(slot)) return null;
    return new Reference(slot);
}

function condition(plan: Plan, access: SlotAccess, row: Routine, start: uint32, choice: uint32): Expression | null {
    const test: borrow<Statement> = row.statements[choice];
    if (!is<If>(test) || !is<Reference>(test.test) || !plain(test.test)) return null;
    let at = next(row, start);
    if (at === choice) return new Reference(test.test.slot);
    const first: borrow<Statement> = row.statements[at];
    let alias: uint32 | null = null;
    let source: uint32 = 0;
    if (is<Assign>(first) && is<Reference>(first.value) && plain(first.value)) {
        alias = target(first);
        if (alias === null || !once(plan, access, alias)) return null;
        source = first.value.slot;
        at = next(row, at + 1);
        if (at === choice && test.test.slot === alias) return new Reference(source);
    }
    if (at >= choice || next(row, at + 1) !== choice) return null;
    const last: borrow<Statement> = row.statements[at];
    if (!is<Assign>(last) || !is<Binary>(last.value) || !comparison(last.value)) return null;
    const id = target(last);
    if (id === null || id !== test.test.slot || !once(plan, access, id)) return null;
    const left = input(row, last.value.left, alias, source);
    const right = input(row, last.value.right, alias, source);
    if (left === null || right === null) return null;
    return new Binary(move(left), last.value.operator, move(right), null);
}

class LoopSite {
    readonly label: uint32;
    readonly step: uint32;
    readonly end: uint32;
    constructor(label: uint32, step: uint32, end: uint32) {
        this.label = label;
        this.step = step;
        this.end = end;
    }
}

// Only the supplied guard may absorb a test. Preserve other step labels
// and after-loop destinations for non-local control transfers.
function loop(plan: Plan, access: SlotAccess, row: mut<Routine>, site: LoopSite): void {
    const label = site.label;
    const step = site.step;
    const end = site.end;
    const entry: borrow<Statement> = row.statements[label];
    if (!is<Label>(entry)) return;
    const mark = entry.number;
    const id = row.loops.get(mark);
    if (id === null) return;
    const proof = guard(plan.code, plan.nesting, new Id<OperationRow>(id));
    if (proof === null) return;
    const trailing = is<LoopStep>(proof.phase);
    const start = (trailing ? step : label) + 1;
    const stop = trailing ? end : step;
    let choice = start;
    while (choice < stop && !is<If>(row.statements[choice])) choice += 1;
    if (choice >= stop) return;
    const branch: borrow<Statement> = row.statements[choice];
    if (!is<If>(branch) || branch.operation === null || branch.operation !== proof.choice.position) return;
    const other = next(row, choice + 1);
    if (other >= stop || !is<Else>(row.statements[other])) return;
    const exit = next(row, other + 1);
    if (exit >= stop) return;
    const jump: borrow<Statement> = row.statements[exit];
    if (!is<Goto>(jump) || jump.target.number !== mark || jump.target.part.suffix !== loopDone.suffix) return;
    const close = next(row, exit + 1);
    if (close >= stop || !is<End>(row.statements[close]) || (trailing && next(row, close + 1) !== end)) return;
    const test = condition(plan, access, row, start, choice);
    if (test === null) return;
    for (let i = start; i <= close; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Assign>(item) && item.target !== null) row.omitted.add(item.target.slot);
        row.statements[i] = new Skip();
    }
    if (trailing) {
        row.statements[label] = new Repeat(false, null);
        row.statements[end] = new Repeat(true, move(test));
    } else {
        row.statements[label] = new Repeat(false, move(test));
        row.statements[end] = new End();
    }
}

function loops(plan: Plan, access: SlotAccess, row: mut<Routine>): void {
    let starts = new Map<uint32, uint32>();
    let steps = new Map<uint32, uint32>();
    let extra = new Set<uint32>();
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const label: borrow<Statement> = row.statements[i];
        if (is<Goto>(label) && label.target.part.suffix === loopTest.suffix) {
            if (!steps.has(label.target.number)) extra.add(label.target.number);
            continue;
        }
        if (!is<Label>(label)) continue;
        if (label.part.suffix === loopTest.suffix) starts.set(label.number, i);
        else if (label.part.suffix === loopStep.suffix) steps.set(label.number, i);
        else if (label.part.suffix === loopDone.suffix && i > 0 && !extra.has(label.number)) {
            const start = starts.get(label.number);
            const step = steps.get(label.number);
            if (start !== null && step !== null) loop(plan, access, row, new LoopSite(start, step, i - 1));
        }
    }
}

export function branches(plan: Plan, access: SlotAccess, row: mut<Routine>): void {
    if (row.outcome !== null) return;
    if (row.loops.count !== 0) loops(plan, access, row);
    const ends = boundaries(row);
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        if (is<Assign>(row.statements[i])) {
            if (next(row, i) === i) ladder(plan, access, ends, row, i);
        }
        else {
            const answer = known(row.statements[i]);
            if (answer !== null) select(row, i, ends, answer);
        }
    }
}
