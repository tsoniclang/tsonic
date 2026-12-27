import type { Call } from "@core/operations/call";
import { frameBody } from "@program/targets/control/frames";
import type { Tree } from "../../tree/tree.js";
import type { Plan } from "../slots/plan.js";
import { Binary, Cast, Literal, Negated, Reference, type Expression } from "../../tree/expression.js";
import type { OperationId } from "@core/operations/operation";
import { Advance, Element, Entry, Loop, Produce, Scalar } from "@core/operations/control";
import type { Routine } from "../../tree/routine.js";
import { Assign, BeginScan, End, Else, Goto, If, IfEnded, Label, Line, ReceiveItem, RequestItem, Round, Scan, SelectCase, SetFlag, Try, loopDone, loopStep, loopTest, type Statement } from "../../tree/statement.js";

// The traversal answer identifies the outer loop. A forwarded child
// instead receives the running consumer from its enclosing iterator.
export function maker(plan: Plan, id: OperationId, call: Call, row: mut<Routine>): void {
    const loop = plan.frames.traversal(row.method, id, false);
    if (loop === null) return;
    const body = frameBody(plan.program, plan.shapes.selected.bodies, call);
    if (body === null) throw new Error("Missing traversal maker");
    const operation = plan.code.body.row(loop).operation;
    const request = plan.code.request(loop);
    if (request === null || !is<Loop>(operation) || operation.step.count !== 0) return;
    const next = plan.code.body.row(request).operation;
    if (!is<Advance>(next) || !is<Produce>(next.item)) return;
    const result = next.item.value.position;
    if (row.slots[result].type.scalar) row.makers.set(request.position, new Round(operation.mark.position, body, result));
}

// Record the two CLR sites as this Advance is written. Its failed and
// ended blocks never move into the consumer.
export function round(row: mut<Routine>, id: OperationId, start: uint32, after: uint32): void {
    let site = row.makers.get(id.position);
    if (site === null || after === start || !is<ReceiveItem>(row.statements[after - 1])) return;
    let first = start;
    while (first < after && is<Line | Try>(row.statements[first])) first += 1;
    if (first === after || !is<RequestItem>(row.statements[first])) return;
    site.request = row.statements.count - first;
    site.delivery = row.statements.count - after + 1;
    row.statements.add(site);
}

// Execute once per activation, before the label targeted by the next round.
export function begin(plan: Plan, loop: OperationId, routine: mut<Routine>): void {
    const id = plan.code.request(loop);
    if (id === null) return;
    const op = plan.code.body.row(id).operation;
    if (!is<Advance>(op)) throw new Error("Expected Advance");
    if (!is<Produce>(op.item)) {
        routine.statements.add(new BeginScan(op.source.position, is<Element>(op.item)));
        return;
    }
    const offer = plan.frames.relay(routine.method, loop);
    if (offer !== null) {
        routine.relays.add(id.position);
        routine.relays.add(offer.position);
    }
}

// A producer instead transfers its cursor to the pending request in suspend.
export function scan(source: uint32, item: Element | Entry | Scalar, routine: mut<Routine>): void {
    const result = is<Scalar>(item) ? item.value : item.at;
    const method = is<Scalar>(item) ? "TryNextScalar" : is<Entry>(item) ? "TryNextLive" : null;
    routine.statements.add(new Scan(source, result.position, method));
    routine.statements.add(new IfEnded(result.position, null, false));
}

// A callback cannot capture a ref local, including one bound before the
// loop. Accept only scalar operations that cannot throw into the producer.
function scalar(row: Routine, bound: Set<uint32>, value: Expression): boolean {
    if (is<Literal>(value)) return true;
    if (is<Reference>(value)) {
        if (value.constant || value.fields.count !== 0 || value.retain || value.take || value.arm !== null) return false;
        const slot = row.slots[value.slot];
        return slot.type.scalar && !slot.captured && (slot.mode === "" || bound.has(value.slot));
    }
    if (is<Binary>(value)) return !value.text && !value.position && !value.exact && value.operator !== "/" && value.operator !== "%" &&
        scalar(row, bound, value.left) && scalar(row, bound, value.right);
    if (is<Cast>(value)) return !value.exact && value.type.scalar && scalar(row, bound, value.value);
    return is<Negated>(value) && scalar(row, bound, value.value);
}

function local(row: Routine, bound: mut<Set<uint32>>, item: Statement, loop: uint32): boolean {
    if (is<Line | End | Else | SetFlag>(item)) return true;
    if (is<SelectCase>(item)) return !item.test;
    if (is<Goto>(item)) return item.target.number === loop &&
        (item.target.part.suffix === loopDone.suffix || item.target.part.suffix === loopStep.suffix);
    if (is<If>(item)) return scalar(row, bound, item.test);
    if (!is<Assign>(item) || item.install || item.collect || item.target === null) return false;
    if (!scalar(row, bound, item.value)) return false;
    if (item.bind) {
        if (!row.atBinding.has(item.target.slot)) return false;
        bound.add(item.target.slot);
    }
    return scalar(row, bound, item.target);
}

function backedge(row: Routine, start: uint32, loop: uint32): uint32 | null {
    let bound = new Set<uint32>();
    for (let i = start + 1; i < row.statements.count; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Label>(item)) {
            if (item.number !== loop || item.part.suffix !== loopStep.suffix || i + 1 === row.statements.count) return null;
            const next: borrow<Statement> = row.statements[i + 1];
            if (!is<Goto>(next) || next.target.number !== loop || next.target.part.suffix !== loopTest.suffix) return null;
            return i + 1;
        }
        if (!local(row, bound, item, loop)) return null;
    }
    return null;
}

function mark(item: mut<Statement>): void {
    if (is<RequestItem>(item)) item.walk = true;
    else if (is<ReceiveItem>(item)) item.walk = true;
    else if (is<Round>(item)) item.walk = true;
    else if (is<Goto>(item) && item.target.part.suffix !== loopStep.suffix) item.round = true;
}

function consume(row: mut<Routine>, relays: Set<uint32>): void {
    if (row.makers.count === 0) return;
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        const site: borrow<Statement> = row.statements[i];
        if (!is<Round>(site) || !relays.has(site.maker)) continue;
        const end = backedge(row, i, site.loop);
        if (end === null) continue;
        const request = i - site.request;
        const delivery = i - site.delivery;
        mark(row.statements[request]);
        mark(row.statements[delivery]);
        for (let j = i; j <= end; j += 1) mark(row.statements[j]);
        i = end;
    }
}

export function consumers(tree: mut<Tree>): void {
    let relays = new Set<uint32>();
    for (const row of tree.methods) if (row.iterator && row.relays.count !== 0) relays.add(row.method);
    if (relays.count === 0) return;
    for (let i: uint32 = 0; i < tree.methods.count; i += 1) consume(tree.methods[i], relays);
}
