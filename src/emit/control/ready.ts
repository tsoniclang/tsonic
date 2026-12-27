import { Invoke, type Reference } from "../../tree/expression.js";
import { Assign, End, EndCondition, Line, OnClose, Park, RequestItem, Wait, type Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";

// A direct call followed immediately by its sole wait has no intervening
// transfer or exceptional edge. Only remove an empty interruption path.
function paired(row: Routine, index: uint32, ready: Set<uint32>): uint32 | null {
    const wait: borrow<Statement> = row.statements[index];
    if (!is<Wait>(wait) || wait.install || row.statements.count - index < 4) return null;
    if (!is<OnClose>(row.statements[index + 1]) || !is<EndCondition>(row.statements[index + 2]) ||
        !is<End>(row.statements[index + 3])) return null;
    let previous = index;
    while (previous !== 0 && is<Line>(row.statements[previous - 1])) previous -= 1;
    if (previous === 0) return null;
    const assign: borrow<Statement> = row.statements[previous - 1];
    if (!is<Assign>(assign) || !is<Invoke>(assign.value) || !assign.install || assign.bind) return null;
    const target: borrow<Reference | null> = assign.target;
    if (target === null || target.constant || target.fields.count !== 0 || target.slot !== wait.task) return null;
    if (!assign.value.direct || assign.value.native || assign.value.slot !== null ||
        assign.value.callee !== null || !ready.has(assign.value.method)) return null;
    return previous - 1;
}

function immediate(row: Routine, ready: Set<uint32>): Map<uint32, uint32> | null {
    const outcome = row.outcome;
    if (outcome === null || row.result.item !== "" || row.iterator || row.captures.count !== 0 ||
        outcome.storage() || outcome.address || row.environments.count !== 0) return null;
    let pairs = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Park>(item) || (is<RequestItem>(item) && item.waits)) return null;
        if (!is<Wait>(item)) continue;
        const start = paired(row, i, ready);
        if (start === null) return null;
        pairs.set(start, i);
    }
    return move(pairs);
}

// Seed only bodies that cannot suspend. Cycles without a proven leaf
// stay on the dispatcher. A task used as a value retains the Job ABI.
export function selectReady(tree: mut<Tree>): void {
    let ready = new Set<uint32>();
    let changed = true;
    while (changed) {
        changed = false;
        let index = tree.methods.count;
        while (index !== 0) {
            index -= 1;
            const key = tree.methods[index].method;
            if (ready.has(key)) continue;
            const pairs = immediate(tree.methods[index], ready);
            if (pairs === null) continue;
            tree.methods[index].immediate = move(pairs);
            ready.add(key);
            changed = true;
        }
    }
}
