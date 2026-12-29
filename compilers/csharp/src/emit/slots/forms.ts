import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { ListAction, listLen } from "@core/operations/machine";
import {
    Aggregate,
    Binary,
    Cast,
    CollectionCall,
    Invoke,
    Literal,
    Negated,
    NumericCall,
    Reference,
    type Expression,
    type Operand,
} from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import {
    Assign,
    BeginScan,
    Scan,
    Break,
    Loop,
    If,
    IfEnded,
    Line,
    Return,
    Wait,
    type Statement,
} from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { uses } from "./places.js";

function direct(value: Expression): boolean {
    return (
        is<Reference>(value) &&
        !value.constant &&
        !value.lend &&
        !value.take &&
        !value.retain &&
        value.arm === null &&
        value.materialize === null &&
        !value.address &&
        !value.descriptor &&
        value.fields.len() === 0
    );
}

// Count statements in execution blocks, including duplicated return tails.
// Synthetic references such as scan positions and received values also write.
function counts(row: Routine): Uint32Vector {
    let seen = zeros(row.slots.len());
    for (const block of row.blocks) {
        for (const index of block.nodes) {
            const item: borrow<Statement> = row.nodes[index];
            let slots = new Map<uint32, uint32>();
            uses(slots, 0, item);
            if (is<Wait>(item) && item.result !== null) {
                slots.set(item.result, 0);
            }
            if (is<Scan>(item)) {
                slots.set(item.result, 0);
            }
            if (is<Loop>(item) && item.counter !== null) {
                slots.set(item.counter.source, 0);
                slots.set(item.counter.result, 0);
            }
            for (const slot of slots) {
                const count = seen.at(slot.key) + 1;
                seen.replace(slot.key, count);
            }
        }
    }
    return move(seen);
}

function plain(row: Routine, id: uint32): boolean {
    const slot = row.slots[id];
    return (
        slot.mode.isEmpty() &&
        !slot.captured &&
        !row.kept.contains(id) &&
        !row.nativeSlots.contains(id) &&
        !row.omitted.contains(id) &&
        !row.lent.contains(id) &&
        (slot.type.scalar || !slot.optional.isEmpty())
    );
}

function eligible(row: Routine, item: Assign): boolean {
    const target: borrow<Reference | null> = item.target;
    return (
        !item.install &&
        !item.bind &&
        !item.collect &&
        target !== null &&
        direct(target) &&
        plain(row, target.slot) &&
        !row.sourceNames.containsKey(target.slot)
    );
}

function transfer(row: Routine, slot: uint32, next: Statement): uint32 | null {
    if (
        !is<Assign>(next) ||
        next.bind ||
        next.collect ||
        next.install ||
        next.target === null ||
        !direct(next.target) ||
        !is<Reference>(next.value) ||
        !direct(next.value) ||
        next.value.slot !== slot
    ) {
        return null;
    }
    const into = next.target.slot;
    if (into === slot || !plain(row, into) || row.slots[slot].type.keyword !== row.slots[into].type.keyword) {
        return null;
    }
    return into;
}

// Only a value parameter may consume the snapshot directly. A loan
// argument must still name the place originally chosen for it.
function consumes(item: Statement, slot: uint32): boolean {
    if (is<If>(item)) {
        return is<Reference>(item.test) && item.test.slot === slot && direct(item.test);
    }
    if (!is<Assign>(item) || item.bind || item.install || item.collect) {
        return false;
    }
    const value: borrow<Expression> = item.value;
    if (is<Reference>(value)) {
        return value.slot === slot && direct(value);
    }
    if (is<Binary | NumericCall>(value)) {
        if (!scalarOperand(value.left) || !scalarOperand(value.right)) {
            return false;
        }
        return (
            (is<Reference>(value.left) && value.left.slot === slot) ||
            (is<Reference>(value.right) && value.right.slot === slot)
        );
    }
    if (is<Cast | Negated>(value)) {
        return is<Reference>(value.value) && value.value.slot === slot && direct(value.value);
    }
    if (is<Aggregate>(value) && value.armIndex !== null && value.items.len() === 1) {
        const only: borrow<Operand> = value.items[0];
        return is<Reference>(only) && only.slot === slot && direct(only);
    }
    if (!is<Invoke>(value) || value.callee !== null || value.native || !value.direct || value.slot !== null) {
        return false;
    }
    for (let i: uint32 = 0; i < value.arguments.len(); i += 1) {
        const arg: borrow<Operand> = value.arguments[i];
        if (!value.modes[i].isEmpty() || !scalarOperand(arg)) {
            return false;
        }
    }
    for (const arg of value.arguments) {
        if (is<Reference>(arg) && arg.slot === slot) {
            return true;
        }
    }
    return false;
}

function scalarOperand(value: Operand): boolean {
    return is<Literal>(value) || direct(value);
}

function alias(row: Routine, item: Assign, next: Statement): uint32 | null {
    if (!is<Reference>(item.value) || !direct(item.value) || item.target === null) {
        return null;
    }
    const from = item.value.slot;
    const into = item.target.slot;
    if (from === into || !plain(row, from) || row.slots[from].type.keyword !== row.slots[into].type.keyword) {
        return null;
    }
    return consumes(next, into) ? from : null;
}

function fold(row: mut<Routine>, hits: Uint32Vector, left: uint32, right: uint32, skip: mut<Set<uint32>>): void {
    const first: borrow<Statement> = row.nodes[left];
    if (!is<Assign>(first) || first.target === null || !eligible(row, first)) {
        return;
    }
    const id = first.target.slot;
    if (hits.at(id) !== 2) {
        return;
    }
    const next: borrow<Statement> = row.nodes[right];
    if (
        is<If>(next) &&
        is<Reference>(next.test) &&
        next.test.slot === id &&
        direct(next.test) &&
        !first.fails &&
        first.site === null &&
        is<Binary | Negated>(first.value)
    ) {
        let test: mut<Statement> = row.nodes[right];
        if (is<If>(test)) {
            test.predicate = left;
        }
        row.omitted.insert(id);
        skip.insert(left);
        return;
    }
    const into = transfer(row, id, next);
    if (into !== null) {
        let step: mut<Statement> = row.nodes[left];
        if (is<Assign>(step)) {
            step.target = new Reference(into);
        }
        row.omitted.insert(id);
        skip.insert(right);
        return;
    }
    const source = alias(row, first, next);
    if (source !== null) {
        const root = row.aliases.get(source) ?? source;
        row.aliases.set(id, root);
        row.omitted.insert(id);
        skip.insert(left);
    }
}

function silentDescriptor(row: Routine, hits: Uint32Vector, item: Assign): boolean {
    const target: borrow<Reference | null> = item.target;
    if (
        target === null ||
        !direct(target) ||
        !is<Reference>(item.value) ||
        !direct(item.value) ||
        item.collect ||
        item.install ||
        item.bind ||
        item.fails ||
        item.site !== null
    ) {
        return false;
    }
    const slot = target.slot;
    const variable = row.slots[slot];
    return (
        hits.at(slot) === 1 &&
        variable.type.borrowed &&
        variable.type.keyword === "global::Tsonic.Runtime.Binding" &&
        !variable.captured &&
        !row.kept.contains(slot) &&
        !row.nativeSlots.contains(slot) &&
        !row.sourceNames.containsKey(slot)
    );
}

function sequence(row: mut<Routine>, hits: Uint32Vector, block: uint32, skip: mut<Set<uint32>>): void {
    let previous: uint32 | null = null;
    for (let i: uint32 = 0; i < row.blocks[block].nodes.len(); i += 1) {
        const index = row.blocks[block].nodes[i];
        if (is<Line>(row.nodes[index]) || skip.contains(index)) {
            continue;
        }
        const item: borrow<Statement> = row.nodes[index];
        if (is<Assign>(item) && item.target !== null && silentDescriptor(row, hits, item)) {
            const id = item.target.slot;
            row.omitted.insert(id);
            skip.insert(index);
            continue;
        }
        if (previous !== null) {
            fold(row, hits, previous, index, skip);
        }
        if (!skip.contains(index)) {
            previous = index;
        }
    }
}

function actions(row: Routine, block: uint32): uint32[] {
    let actions: uint32[] = [];
    for (const index of row.blocks[block].nodes) {
        if (is<Line>(row.nodes[index])) {
            continue;
        }
        actions.push(index);
        if (actions.len() === 3) {
            break;
        }
    }
    return move(actions);
}

// Moving a header over a label would restart the counter. Keep that
// loop in its original form, as well as any nontrivial exhausted edge.
function counter(row: Routine, begin: BeginScan, loop: Loop, skip: mut<Set<uint32>>): Scan | null {
    if (!begin.bounded || loop.after || loop.test !== null || row.crossings.contains(`L${loop.mark}_test`)) {
        return null;
    }
    const body = actions(row, loop.body);
    if (body.len() < 2) {
        return null;
    }
    const scan: borrow<Statement> = row.nodes[body[0]];
    const test: borrow<Statement> = row.nodes[body[1]];
    if (
        !is<Scan>(scan) ||
        scan.method !== null ||
        scan.source !== begin.source ||
        !is<If>(test) ||
        test.invert ||
        test.no !== null ||
        !is<IfEnded>(test.test) ||
        test.test.result !== scan.result ||
        test.test.waits ||
        test.test.operation !== null
    ) {
        return null;
    }
    const done = actions(row, test.yes);
    if (done.len() !== 1 || !is<Break>(row.nodes[done[0]])) {
        return null;
    }
    skip.insert(body[0]);
    skip.insert(body[1]);
    return scan;
}

function scans(row: mut<Routine>, block: uint32, skip: mut<Set<uint32>>): void {
    let start: uint32 | null = null;
    for (let i: uint32 = 0; i < row.blocks[block].nodes.len(); i += 1) {
        const index = row.blocks[block].nodes[i];
        const item: borrow<Statement> = row.nodes[index];
        if (is<Line>(item)) {
            continue;
        }
        const begins = is<BeginScan>(item);
        if (is<Loop>(item) && start !== null) {
            const begin: borrow<Statement> = row.nodes[start];
            if (is<BeginScan>(begin)) {
                const scan = counter(row, begin, item, skip);
                if (scan !== null) {
                    skip.insert(start);
                    let loop: mut<Statement> = row.nodes[index];
                    if (is<Loop>(loop)) {
                        loop.counter = scan;
                    }
                }
            }
        }
        start = begins ? index : null;
    }
}

function simplify(row: mut<Routine>): void {
    const suspended = row.outcome !== null && !row.inlineBody;
    const hits = counts(row);
    let skip = new Set<uint32>();
    for (let block: uint32 = 0; block < row.blocks.len(); block += 1) {
        scans(row, block, skip);
        if (!suspended) {
            sequence(row, hits, block, skip);
        }
    }
    if (skip.len() !== 0) {
        compact(row, skip);
    }
    if (suspended) {
        return;
    }
    operands(row, hits);
    scalarTails(row);
}

function compact(row: mut<Routine>, skip: Set<uint32>): void {
    for (let block: uint32 = 0; block < row.blocks.len(); block += 1) {
        let kept: uint32[] = [];
        let work = false;
        for (const id of row.blocks[block].nodes) {
            if (skip.contains(id)) {
                continue;
            }
            kept.push(id);
            if (!is<Line>(row.nodes[id])) {
                work = true;
            }
        }
        row.blocks[block].nodes = move(kept);
        row.blocks[block].work = work;
    }
}

// Once the right operand has been forwarded, a preceding plain copy
// can be the left operand of the same expression. Stop at the first
// instruction that still runs. Only direct value reads are movable.
function operands(row: mut<Routine>, hits: Uint32Vector): void {
    let skip = new Set<uint32>();
    for (let block: uint32 = 0; block < row.blocks.len(); block += 1) {
        let next: uint32 | null = null;
        for (let i = row.blocks[block].nodes.len(); i > 0; i -= 1) {
            const index = row.blocks[block].nodes[i - 1];
            const item: borrow<Statement> = row.nodes[index];
            if (is<Line>(item)) {
                continue;
            }
            if (next !== null && is<Assign>(item) && item.target !== null && eligible(row, item)) {
                const id = item.target.slot;
                const use: borrow<Statement> = row.nodes[next];
                if (hits.at(id) === 2 && is<Assign>(use) && is<Binary | NumericCall>(use.value)) {
                    const source = alias(row, item, use);
                    if (source !== null) {
                        row.aliases.set(id, source);
                        row.omitted.insert(id);
                        skip.insert(index);
                        continue;
                    }
                }
            }
            next = index;
        }
    }
    if (skip.len() !== 0) {
        compact(row, skip);
    }
}

// A shared result slot in distributed return tails can disappear only
// when every touch belongs to a store immediately followed by its return.
function pairs(row: Routine): Map<uint32, uint32> {
    let result = new Map<uint32, uint32>();
    const type = row.outcome ?? row.result;
    for (const block of row.blocks) {
        let last: uint32 | null = null;
        for (const id of block.nodes) {
            const item: borrow<Statement> = row.nodes[id];
            if (is<Line>(item)) {
                continue;
            }
            if (last !== null && is<Return>(item) && item.slot !== null) {
                const first: borrow<Statement> = row.nodes[last];
                if (
                    is<Assign>(first) &&
                    !first.returning &&
                    first.target !== null &&
                    first.target.slot === item.slot &&
                    type.keyword === row.slots[item.slot].type.keyword &&
                    eligible(row, first)
                ) {
                    result.set(last, id);
                }
            }
            last = id;
        }
    }
    return move(result);
}

function scalarTails(row: mut<Routine>): void {
    if (row.constructs || row.iterator) {
        return;
    }
    const tails = pairs(row);
    if (tails.len() === 0) {
        return;
    }
    const touches = counts(row);
    let matched = zeros(row.slots.len());
    for (const pair of tails) {
        const item: borrow<Statement> = row.nodes[pair.value];
        if (!is<Return>(item) || item.slot === null) {
            continue;
        }
        const hits = matched.at(item.slot) + 2;
        matched.replace(item.slot, hits);
    }
    let skip = new Set<uint32>();
    for (const pair of tails) {
        let first: mut<Statement> = row.nodes[pair.key];
        if (!is<Assign>(first) || first.target === null) {
            continue;
        }
        const id = first.target.slot;
        if (matched.at(id) !== touches.at(id)) {
            continue;
        }
        first.returning = true;
        row.omitted.insert(id);
        skip.insert(pair.value);
    }
    if (skip.len() !== 0) {
        compact(row, skip);
    }
}

function readOnly(row: Routine, item: Statement, slot: uint32): boolean {
    if (is<BeginScan | Scan>(item)) {
        return true;
    }
    if (!is<Assign>(item) || item.target === null || item.target.constant) {
        return false;
    }
    const target = row.slots[item.target.slot];
    const value: borrow<Expression> = item.value;
    if (is<CollectionCall>(value)) {
        const op = value.indexed;
        const count = op === null ? value.method === "Count" : is<ListAction>(op) && listLen.same(op.action);
        return value.slot !== null && value.slot === slot && count && target.type.scalar;
    }
    if (!is<Reference>(value) || value.constant || value.address || value.take || value.lend) {
        return false;
    }
    if (value.fields.len() === 0) {
        return (
            target.type.listForm === "slice" &&
            row.slots[value.slot].type.listForm === "slice" &&
            item.bind &&
            item.target.fields.len() === 0
        );
    }
    return value.slot === slot && target.type.scalar && !item.bind && !item.install;
}

// Projection alone need not make an element read escape. All uses of
// this routine's projected reads must be stack-safe, including its aliases.
function span(row: Routine): boolean {
    if ((row.outcome !== null && !row.onlyReady) || row.captures.len() !== 0 || row.result.view || row.result.address) {
        return false;
    }
    let found = false;
    for (const slot of row.inputs) {
        if (row.slots[slot].type.listForm === "slice") {
            found = true;
        }
    }
    if (!found) {
        return false;
    }
    for (let i: uint32 = 0; i < row.slots.len(); i += 1) {
        if (row.slots[i].type.listForm !== "slice") {
            continue;
        }
        if (row.slots[i].captured || row.kept.contains(i) || row.nativeSlots.contains(i)) {
            return false;
        }
    }
    for (const item of row.nodes) {
        let touched = new Map<uint32, uint32>();
        uses(touched, 0, item);
        for (const entry of touched) {
            if (row.slots[entry.key].type.listForm === "slice" && !readOnly(row, item, entry.key)) {
                return false;
            }
        }
    }
    return true;
}

function project(row: mut<Routine>): void {
    for (let i: uint32 = 0; i < row.slots.len(); i += 1) {
        const type = row.slots[i].type;
        if (type.listForm !== "slice") {
            continue;
        }
        let form = new Type(`global::System.ReadOnlySpan<${type.viewItem}>`);
        form.include(type);
        form.viewItem = type.viewItem;
        form.listForm = "read";
        form.view = type.view;
        row.slots[i].type = form;
    }
}

function called(row: Routine, paired: mut<Set<uint32>>, publicJobs: mut<Set<uint32>>): void {
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        const item: borrow<Statement> = row.nodes[i];
        if (!is<Assign>(item) || !is<Invoke>(item.value)) {
            continue;
        }
        const call: borrow<Invoke> = item.value;
        if (call.native || !call.direct || call.slot !== null) {
            continue;
        }
        if (row.readyPairs.containsKey(i)) {
            paired.insert(call.method);
        } else {
            publicJobs.insert(call.method);
        }
    }
}

function calls(row: mut<Routine>, spans: Set<uint32>): void {
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        let item: mut<Statement> = row.nodes[i];
        if (!is<Assign>(item) || !is<Invoke>(item.value)) {
            continue;
        }
        if (!item.value.direct || item.value.native || item.value.slot !== null || !spans.contains(item.value.method)) {
            continue;
        }
        for (let n: uint32 = 0; n < item.value.modes.len(); n += 1) {
            if (item.value.modes[n] === "arraySlice") {
                item.value.modes[n] = "";
            }
        }
    }
}

export function ordinary(tree: mut<Tree>, separate: Set<uint32>, main: uint32 | null): void {
    let paired = new Set<uint32>();
    let publicJobs = new Set<uint32>();
    let spans = new Set<uint32>();
    for (const row of tree.methods) {
        called(row, paired, publicJobs);
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        let row: mut<Routine> = tree.methods[i];
        if (
            !separate.contains(row.method) &&
            (main === null || row.method !== main) &&
            row.symbol === null &&
            row.attributes.len() === 0
        ) {
            row.onlyReady = row.inlineBody && paired.contains(row.method) && !publicJobs.contains(row.method);
            if (span(row)) {
                spans.insert(row.method);
                project(row);
            }
        }
        simplify(row);
    }
    if (spans.len() !== 0) {
        for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
            calls(tree.methods[i], spans);
        }
    }
}
