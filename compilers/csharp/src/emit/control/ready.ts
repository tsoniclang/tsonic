import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Graph } from "@base/order/graph";
import type { OperationRow } from "@core/operations/operation";
import type { Shapes } from "../../layout/size.js";
import { frameSlots } from "./suspend.js";
import type { BodyList } from "@program/rows/body-list";
import { ready, type ReadyTasks } from "@program/targets/selection/ready";
import { Invoke, type Reference } from "../../tree/expression.js";
import { Assign, Park, RequestItem, Storage, Wait, type Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";

// The runner consumes a completed Job inline, also through nested waits.
// The shared proof identifies both operations. Only combine them when
// the CLR code can use a direct entry with no separate close or install.
function paired(
    tasks: ReadyTasks,
    row: Routine,
    index: uint32,
    calls: Map<uint32, uint32>,
    callers: mut<Graph>,
): uint32 | null {
    const wait: borrow<Statement> = row.nodes[index];
    if (!is<Wait>(wait) || wait.install || row.blocks[wait.closed].work) {
        return null;
    }
    const proof = tasks.at(row.method, new Id<OperationRow>(wait.operation));
    if (proof === null) {
        return null;
    }
    const previous = calls.get(proof.call.position);
    if (previous === null) {
        return null;
    }
    const assign: borrow<Statement> = row.nodes[previous];
    if (!is<Assign>(assign) || !is<Invoke>(assign.value) || !assign.install || assign.bind) {
        return null;
    }
    const target: borrow<Reference | null> = assign.target;
    if (target === null || target.constant || target.fields.len() !== 0 || target.slot !== wait.task) {
        return null;
    }
    const call: borrow<Invoke> = assign.value;
    if (
        !call.direct ||
        call.native ||
        call.slot !== null ||
        call.callee !== null ||
        call.method !== proof.callee ||
        call.operation === null ||
        call.operation !== proof.call.position
    ) {
        return null;
    }
    callers.connect(proof.callee, row.method);
    return previous;
}

function collect(tasks: ReadyTasks, row: mut<Routine>, callers: mut<Graph>): boolean {
    const outcome = row.outcome;
    if (outcome === null || row.result.item !== "" || row.iterator) {
        return false;
    }
    let complete = row.captures.len() === 0 && !outcome.storage() && !outcome.address && row.cells.len() === 0;
    let calls = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        const item: borrow<Statement> = row.nodes[i];
        if (is<Assign>(item) && is<Invoke>(item.value) && item.value.operation !== null) {
            if (calls.containsKey(item.value.operation)) {
                row.readyPairs.clear();
                return false;
            }
            calls.set(item.value.operation, i);
        }
        if (is<Park>(item) || (is<RequestItem>(item) && item.waits)) {
            complete = false;
        }
        if (!is<Wait>(item)) {
            continue;
        }
        const start = paired(tasks, row, i, calls, callers);
        if (start === null) {
            complete = false;
        } else {
            row.readyPairs.set(start, i);
        }
    }
    return complete;
}

// The call writes the result directly. Its task never occupies storage.
function omitJobs(row: mut<Routine>, ordinary: Uint32Vector): void {
    if (row.readyPairs.len() === 0) {
        return;
    }
    let excluded: uint32[] = [];
    for (const pair of row.readyPairs) {
        const call: borrow<Statement> = row.nodes[pair.key];
        const wait: borrow<Statement> = row.nodes[pair.value];
        if (!is<Assign>(call) || !is<Invoke>(call.value) || !is<Wait>(wait)) {
            throw new Error("Missing ready pair");
        }
        if (ordinary.at(call.value.method) !== 0) {
            excluded.push(pair.key);
        } else {
            row.omitted.insert(wait.task);
        }
    }
    for (const id of excluded) {
        row.readyPairs.remove(id);
    }
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        let item: mut<Statement> = row.nodes[i];
        if (!is<Storage>(item)) {
            continue;
        }
        let homes: uint32[] = [];
        for (const slot of item.slots) {
            if (!row.omitted.contains(slot)) {
                homes.push(slot);
            }
        }
        item.slots = move(homes);
    }
}

// A CLR-only restriction of one direct entry also prevents its callers
// from targeting that entry. No second proof of completion is required.
export function selectReady(shapes: Shapes, tree: mut<Tree>): void {
    const bodies: borrow<BodyList> = shapes.selected.bodies;
    const tasks = ready(shapes.program, bodies);
    let callers = new Graph(bodies.count);
    let ordinary = zeros(bodies.count);
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        if (!collect(tasks, tree.methods[i], callers)) {
            ordinary.replace(tree.methods[i].method, 1);
        }
    }
    callers.spread(ordinary);
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        let row: mut<Routine> = tree.methods[i];
        row.inlineBody = ordinary.at(row.method) === 0;
        omitJobs(row, ordinary);
        if (!row.inlineBody && row.outcome !== null && row.result.item === "") {
            frameSlots(shapes, bodies.code(shapes.program, row.method), row);
        }
    }
}
