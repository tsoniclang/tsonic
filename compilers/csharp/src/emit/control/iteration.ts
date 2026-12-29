import type { BodyList } from "@program/rows/body-list";
import { bodyOfTarget, type Target } from "@core/operations/call";
import type { InstanceKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import type { Tree } from "../../tree/tree.js";
import type { Plan } from "../slots/plan.js";
import { Binary, Cast, Literal, Negated, Reference, type Expression } from "../../tree/expression.js";
import type { OperationId } from "@core/operations/operation";
import { Advance, Element, Loop, Produce, Scalar } from "@core/operations/control";
import type { Routine, Block } from "../../tree/routine.js";
import {
    Assign,
    BeginScan,
    Break,
    Continue,
    If,
    IfEnded,
    Line,
    Loop as While,
    ReceiveItem,
    RequestItem,
    Round,
    Scan,
    SelectCase,
    SetFlag,
    type Condition,
    type Statement,
} from "../../tree/statement.js";

// The traversal answer identifies the outer loop. A forwarded child
// instead receives the running consumer from its enclosing iterator.
export function maker(plan: Plan, id: OperationId, target: Target, row: mut<Routine>): void {
    const loop = plan.frames.traversal(row.method, id, false);
    if (loop === null) {
        return;
    }
    const origin = bodyOfTarget(target);
    if (origin === null) {
        throw new Error("Missing traversal maker");
    }
    const bodies: borrow<BodyList> = plan.shapes.selected.bodies;
    const body = is<Id<InstanceKey>>(origin) ? bodies.instance(origin) : bodies.closure(origin);
    const operation = plan.code.body.row(loop).operation;
    const request = plan.code.request(loop);
    if (request === null || !is<Loop>(operation) || operation.step.count !== 0) {
        return;
    }
    const next = plan.code.body.row(request).operation;
    if (!is<Advance>(next) || !is<Produce>(next.item)) {
        return;
    }
    const result = next.item.value.position;
    if (row.slots[result].type.scalar) {
        row.makers.set(request.position, new Round(operation.mark.position, body, result));
    }
}

// A consumer is the remainder of this checked block. Both delivery
// identities were recorded at construction, including protected requests.
export function round(row: mut<Routine>, id: OperationId): void {
    if (!row.makers.containsKey(id.position)) {
        return;
    }
    const body = row.child();
    row.makers[id.position].body = body;
    const site: Round = row.makers[id.position];
    row.add(site);
    row.enter(body);
}

// Execute once per activation, before the label targeted by the next round.
export function begin(plan: Plan, loop: OperationId, routine: mut<Routine>): void {
    const id = plan.code.request(loop);
    if (id === null) {
        return;
    }
    const op = plan.code.body.row(id).operation;
    if (!is<Advance>(op)) {
        throw new Error("Expected Advance");
    }
    if (!is<Produce>(op.item)) {
        routine.add(new BeginScan(op.source.position, is<Element>(op.item)));
        return;
    }
    const offer = plan.frames.relay(routine.method, loop);
    if (offer !== null) {
        routine.relays.insert(id.position);
        routine.relays.insert(offer.position);
    }
}

// A producer instead transfers its cursor to the pending request in suspend.
export function scan(source: uint32, item: Element | Scalar, routine: mut<Routine>): void {
    const result = is<Scalar>(item) ? item.value : item.at;
    const method = is<Scalar>(item) ? "TryNextScalar" : null;
    routine.add(new Scan(source, result.position, method));
    routine.conditional(new IfEnded(result.position, null, false));
}

// A callback cannot capture a ref local, including one bound before the
// loop. Accept only scalar operations that cannot throw into the producer.
function scalar(row: Routine, bound: Set<uint32>, value: Expression): boolean {
    if (is<Literal>(value)) {
        return true;
    }
    if (is<Reference>(value)) {
        if (value.constant || value.fields.len() !== 0 || value.retain || value.take || value.arm !== null) {
            return false;
        }
        const slot = row.slots[value.slot];
        return slot.type.scalar && !slot.captured && (slot.mode === "" || bound.contains(value.slot));
    }
    if (is<Binary>(value)) {
        return (
            !value.text &&
            value.operator !== "/" &&
            value.operator !== "%" &&
            scalar(row, bound, value.left) &&
            scalar(row, bound, value.right)
        );
    }
    if (is<Cast>(value)) {
        return !value.truncating && value.type.scalar && scalar(row, bound, value.value);
    }
    return is<Negated>(value) && scalar(row, bound, value.value);
}

function local(row: Routine, bound: mut<Set<uint32>>, body: uint32): boolean {
    for (const i of row.blocks[body].nodes) {
        const item: borrow<Statement> = row.nodes[i];
        if (is<Line | SetFlag | Continue | Break>(item)) {
            continue;
        }
        if (is<SelectCase>(item) && !item.test) {
            continue;
        }
        if (is<If>(item)) {
            const test: borrow<Expression | Condition> = item.test;
            if (is<Condition>(test) || !scalar(row, bound, test)) {
                return false;
            }
            if (!local(row, bound, item.yes) || (item.no !== null && !local(row, bound, item.no))) {
                return false;
            }
            continue;
        }
        if (!is<Assign>(item) || item.install || item.collect || item.target === null) {
            return false;
        }
        if (!scalar(row, bound, item.value)) {
            return false;
        }
        if (item.bind) {
            if (!row.atBinding.contains(item.target.slot)) {
                return false;
            }
            bound.insert(item.target.slot);
        }
        if (!scalar(row, bound, item.target)) {
            return false;
        }
    }
    return true;
}

function consumer(row: Routine, loop: While, relays: Set<uint32>): uint32 | null {
    if (loop.test !== null || row.blocks[loop.step].work) {
        return null;
    }
    const body: borrow<Block> = row.blocks[loop.body];
    if (body.nodes.len() === 0) {
        return null;
    }
    const index = body.nodes[body.nodes.len() - 1];
    const site: borrow<Statement> = row.nodes[index];
    if (!is<Round>(site) || site.loop !== loop.mark || !relays.contains(site.maker)) {
        return null;
    }
    const request: borrow<Statement> = row.nodes[site.request];
    const delivery: borrow<Statement> = row.nodes[site.delivery];
    if (!is<RequestItem>(request) || request.waits || !is<ReceiveItem>(delivery)) {
        return null;
    }
    let bound = new Set<uint32>();
    return local(row, bound, site.body) ? index : null;
}

function consume(row: mut<Routine>, relays: Set<uint32>): void {
    if (row.makers.len() === 0) {
        return;
    }
    for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
        const loop: borrow<Statement> = row.nodes[i];
        if (!is<While>(loop)) {
            continue;
        }
        const index = consumer(row, loop, relays);
        if (index === null) {
            continue;
        }
        const site: borrow<Statement> = row.nodes[index];
        if (!is<Round>(site)) {
            continue;
        }
        const request = site.request;
        const delivery = site.delivery;
        mark(row.nodes[request]);
        mark(row.nodes[delivery]);
        mark(row.nodes[index]);
    }
}

function mark(item: mut<Statement>): void {
    if (is<RequestItem>(item)) {
        item.walk = true;
    } else if (is<ReceiveItem>(item)) {
        item.walk = true;
    } else if (is<Round>(item)) {
        item.walk = true;
    }
}

export function consumers(tree: mut<Tree>): void {
    let relays = new Set<uint32>();
    for (const row of tree.methods) {
        if (row.iterator && row.relays.len() !== 0) {
            relays.insert(row.method);
        }
    }
    if (relays.len() === 0) {
        return;
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        consume(tree.methods[i], relays);
    }
}
