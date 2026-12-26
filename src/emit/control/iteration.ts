import { Invoke, Reference } from "../../tree/expression.js";
import { Assign, Line, ReleaseValue, RequestItem, type Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { read, uses } from "../slots/places.js";

function destination(row: Routine, item: Statement): uint32 | null {
    if (!is<Assign>(item) || !item.install || item.bind) return null;
    const target: borrow<Reference | null> = item.target;
    if (target === null || target.constant || target.fields.count !== 0) return null;
    const slot = row.slots[target.slot];
    return slot.mode === "" && !slot.captured && slot.type.item !== "" ? target.slot : null;
}

// A direct generator call installs a temporary and immediately takes it
// into the loop. Other uses of either slot require the ordinary cursor.
function loops(row: mut<Routine>, producers: Set<uint32>): void {
    if (row.outcome !== null || row.iterator) return;
    let requests = new Set<uint32>();
    let other = new Map<uint32, uint32>();
    for (const item of row.statements) {
        if (!is<RequestItem>(item)) continue;
        if (item.waits || requests.has(item.cursor)) other.set(item.cursor, 0);
        requests.add(item.cursor);
    }
    if (requests.count === 0) return;
    for (const slot of row.inputs) other.set(slot, 0);
    let pairs = new Map<uint32, uint32>();
    let assigned = new Set<uint32>();
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<ReleaseValue>(item) && item.free && item.hook === null && item.group === null &&
            item.place.fields.count === 0 && requests.has(item.place.slot)) continue;
        const temp = destination(row, item);
        if (temp !== null && i + 1 < row.statements.count && is<Assign>(item) && is<Invoke>(item.value)) {
            const call: borrow<Invoke> = item.value;
            let step = i + 1;
            while (step < row.statements.count && is<Line>(row.statements[step])) step += 1;
            if (step === row.statements.count) { uses(other, i, item); continue; }
            const next: borrow<Statement> = row.statements[step];
            const cursor = destination(row, next);
            if (cursor !== null && requests.has(cursor) && !requests.has(temp) && call.direct && !call.native &&
                call.callee === null && call.slot === null && producers.has(call.method) &&
                is<Assign>(next) && is<Reference>(next.value) && next.value.take && !next.value.constant &&
                next.value.fields.count === 0 && next.value.slot === temp) {
                read(other, i, call);
                if (pairs.has(temp)) other.set(temp, i);
                if (assigned.has(cursor)) other.set(cursor, i);
                pairs.set(temp, cursor);
                assigned.add(cursor);
                i = step;
                continue;
            }
        }
        uses(other, i, item);
    }
    for (const pair of pairs) {
        if (other.has(pair.key) || other.has(pair.value)) continue;
        row.localLoops.set(pair.key, pair.value);
        row.localLoops.set(pair.value, pair.value);
    }
}

export function selectLoops(tree: mut<Tree>): void {
    let producers = new Set<uint32>();
    for (const row of tree.methods) if (row.directIterator) producers.add(row.method);
    if (producers.count === 0) return;
    for (let i: uint32 = 0; i < tree.methods.count; i += 1) loops(tree.methods[i], producers);
}
