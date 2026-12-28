import { Id } from "@base/identity/id";
import { zeros } from "@base/identity/uint32-vector";
import { Graph } from "@base/order/graph";
import type { OperationRow } from "@core/operations/operation";
import type { Shapes } from "../../layout/size.js";
import { frameSlots } from "./suspend.js";
import type { BodyList } from "@program/rows/body-list";
import { ready, type ReadyTasks } from "@program/targets/control/ready";
import { Invoke } from "../../tree/expression.js";
import { Assign, Park, RequestItem, Wait, type Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";

// The runner consumes a completed Job inline, also through nested waits.
// The shared proof identifies both operations. Only combine them when
// the CLR code can use a direct entry with no separate close or install.
function paired(tasks: ReadyTasks, row: Routine, index: uint32, calls: Map<uint32, uint32>, callers: mut<Graph>): uint32 | null {
    const wait: borrow<Statement> = row.nodes[index];
    if (!is<Wait>(wait) || wait.install || row.blocks[wait.closed].work) return null;
    const proof = tasks.at(row.method, new Id<OperationRow>(wait.operation));
    if (proof === null) return null;
    const previous = calls.get(proof.call.position);
    if (previous === null) return null;
    const assign: borrow<Statement> = row.nodes[previous];
    if (!is<Assign>(assign) || !is<Invoke>(assign.value) || !assign.install || assign.bind) return null;
    const call: borrow<Invoke> = assign.value;
    if (!call.direct || call.native || call.slot !== null || call.callee !== null || call.method !== proof.callee ||
        call.operation === null || call.operation !== proof.call.position) return null;
    callers.connect(proof.callee, row.method);
    return previous;
}

function directEntry(tasks: ReadyTasks, row: Routine, callers: mut<Graph>): Map<uint32, uint32> | null {
    const outcome = row.outcome;
    if (outcome === null || row.result.item !== "" || row.iterator || row.captures.count !== 0 ||
        outcome.storage() || outcome.address || row.cells.count !== 0) return null;
    let pairs = new Map<uint32, uint32>();
    let calls = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < row.nodes.count; i += 1) {
        const item: borrow<Statement> = row.nodes[i];
        if (is<Assign>(item) && is<Invoke>(item.value) && item.value.operation !== null) {
            if (calls.has(item.value.operation)) return null;
            calls.set(item.value.operation, i);
        }
        if (is<Park>(item) || (is<RequestItem>(item) && item.waits)) return null;
        if (!is<Wait>(item)) continue;
        const start = paired(tasks, row, i, calls, callers);
        if (start === null) return null;
        pairs.set(start, i);
    }
    return move(pairs);
}

// A CLR-only restriction of one direct entry also prevents its callers
// from targeting that entry. No second proof of completion is required.
export function selectReady(shapes: Shapes, tree: mut<Tree>): void {
    const bodies: borrow<BodyList> = shapes.selected.bodies;
    const tasks = ready(shapes.program, bodies);
    let callers = new Graph(bodies.count);
    let ordinary = zeros(bodies.count);
    for (let i: uint32 = 0; i < tree.methods.count; i += 1) {
        const pairs = directEntry(tasks, tree.methods[i], callers);
        if (pairs === null) ordinary.replace(tree.methods[i].method, 1);
        else tree.methods[i].immediate = move(pairs);
    }
    callers.spread(ordinary);
    for (let i: uint32 = 0; i < tree.methods.count; i += 1) {
        let row: mut<Routine> = tree.methods[i];
        if (ordinary.at(row.method) === 0) continue;
        row.immediate = null;
        if (row.outcome !== null && row.result.item === "") {
            frameSlots(shapes, bodies.code(shapes.program, row.method), row);
        }
    }
}
