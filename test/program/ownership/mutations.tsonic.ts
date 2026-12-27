import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { BreakExit, ContinueExit, Leave, Loop, ReturnExit, Scope } from "../../../src/core/operations/control.js";
import { type Operation, type OperationId, OperationRow } from "../../../src/core/operations/operation.js";
import { AggregateConstant, CallableConstant, ChangedElement, type Constant, FilledConstant, StaticConstant, TextConstant } from "../../../src/core/storage/constant.js";
import { InstanceKey } from "../../../src/core/storage/key.js";
import { CallSignature, Input } from "../../../src/core/storage/signature.js";
import { Block } from "../../../src/core/storage/block.js";
import { LoopMark, ScopeMark, rootScope } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { Place, type Step } from "../../../src/core/storage/place.js";
import { Run } from "../../../src/core/storage/run.js";
import { CaptureSlot, InputSlot, Slot, localSlot } from "../../../src/core/storage/slot.js";
import { move, type mut, type uint32 } from "../../../src/platform/core.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { ProgramRows } from "../../../src/program/rows/program.js";
import { matchesRequirement, validValueGraph } from "../../../src/program/assembly/validation.js";
import type { ResultBinding } from "../../../src/types/rows/origins.js";
import { ownedPassing, readPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { validLocals, validTree } from "../../../src/verify/checks/coverage.js";

function add(rows: mut<BodyRows>, op: Operation): OperationId {
    return rows.operations.add(new OperationRow(new Origin(new Id<Node>(0), roleWritten), op));
}

function one(rows: mut<BodyRows>, id: OperationId): Block {
    let ids = new IdList<OperationRow>();
    ids.append(id);
    return rows.block(ids);
}

export function loopTree(change: string): boolean {
    let rows = new BodyRows();
    rows.scopes.add(new ScopeMark());
    const empty = new Block(0, 0);
    if (change === "empty") return validTree(rows, empty);
    const mark = rows.loops.add(new LoopMark());
    const outer = change === "wrong mark" ? new Id<LoopMark>(1) : mark;
    const jump = change === "continue" ? new Leave(new ContinueExit(mark)) : new Leave(new BreakExit(mark));
    const child = add(rows, jump);
    let body = one(rows, child);
    if (change === "nested" || change === "same mark") {
        const inner = change === "nested" ? rows.loops.add(new LoopMark()) : mark;
        const nested = add(rows, new Loop(inner, body, empty));
        body = one(rows, nested);
    }
    if (change === "cycle") body = one(rows, new Id<OperationRow>(1));
    if (change === "foreign child") body = one(rows, new Id<OperationRow>(44));
    if (change === "orphan") body = empty;
    const loop = add(rows, new Loop(outer, body, change === "duplicate" ? body : empty));
    let root = new IdList<OperationRow>();
    root.append(loop);
    if (change === "inactive break") root.append(add(rows, new Leave(new BreakExit(mark))));
    else if (change === "inactive continue") root.append(add(rows, new Leave(new ContinueExit(mark))));
    else if (change === "root reused") root.append(add(rows, new Scope(rootScope(), empty)));
    else if (change === "foreign scope") root.append(add(rows, new Scope(new Id<ScopeMark>(1), empty)));
    else root.append(add(rows, new Leave(new ReturnExit(null))));
    const block = rows.block(root);
    return validTree(rows, block);
}

export function localRows(change: string): boolean {
    let rows = new BodyRows();
    const root = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const input = rows.slots.add(new Slot(new InputSlot(change === "argument index" ? 1 : 0), type, ownedPassing, null, root));
    const capture = rows.slots.add(new Slot(new CaptureSlot(change === "capture index" ? 1 : 0), type, ownedPassing, null, root));
    const scope = change === "owner scope" ? new Id<ScopeMark>(2) : root;
    const local = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, scope));
    const steps = change === "step" ? rows.pool.single(new Id<Step>(0)) : new Run<Step>(0, 0);
    rows.places.add(new Place(change === "slot" ? new Id<Slot>(3) : local, steps, type));
    const inputs = change === "absent input" ? new Run<Slot>(0, 0) : rows.pool.single(input);
    const captures = rows.pool.single(capture);
    const body = new Body(move(rows), inputs, captures, null, new Block(0, 0));
    return validLocals(body);
}

// Values can point forwards, backwards and twice to the same component.
// The graph test is independent of the type layout check.
export function constantGraph(change: string): boolean {
    let rows = new ProgramRows();
    const type = new Id<TypeRow>(0);
    const first = new Id<Constant>(0);
    const second = new Id<Constant>(1);
    if (change === "self" || change === "cycle" || change === "forward") {
        const edge = rows.pool.single(change === "self" ? first : second);
        rows.constants.add(new AggregateConstant(type, edge));
        if (change === "cycle") rows.constants.add(new AggregateConstant(type, rows.pool.single(first)));
        else rows.constants.add(new TextConstant("leaf"));
    } else {
        rows.constants.add(new TextConstant("leaf"));
        if (change === "open") rows.constants.add(new StaticConstant(type, type));
        else if (change === "missing function") rows.constants.add(new CallableConstant(type, new Id<InstanceKey>(0)));
        else if (change === "dag" || change === "deep" || change === "bad child") {
            let children = new IdList<Constant>();
            children.append(first);
            children.append(change === "bad child" ? new Id<Constant>(2) : first);
            let prior = rows.constants.add(new AggregateConstant(type, rows.pool.run(children)));
            if (change === "deep") {
                for (let i = 0; i < 10000; i += 1) {
                    prior = rows.constants.add(new AggregateConstant(type, rows.pool.single(prior)));
                }
            }
        } else {
            let changes = new IdList<ChangedElement>();
            changes.append(rows.changes.add(new ChangedElement(2, first)));
            const position: uint32 = change === "descending" ? 1 : change === "repeated position" ? 2 : 3;
            const other = rows.changes.add(new ChangedElement(position, change === "element cycle" ? second : first));
            changes.append(change === "bad change" ? new Id<ChangedElement>(2) : other);
            rows.constants.add(new FilledConstant(type, rows.pool.run(changes)));
        }
    }
    return validValueGraph(rows);
}

export function method(change: string): boolean {
    let rows = new ProgramRows();
    const seen = new Id<TypeRow>(0);
    const concrete = new Id<TypeRow>(1);
    const type = new Id<TypeRow>(2);
    const origins = new Id<ResultBinding>(0);
    let wanted = new IdList<Input>();
    wanted.append(rows.inputs.add(new Input(seen, readPassing)));
    wanted.append(rows.inputs.add(new Input(type, ownedPassing)));
    const signature = new CallSignature(rows.pool.run(wanted), true, type, ownedPassing, origins);
    let actual = new IdList<Input>();
    actual.append(rows.inputs.add(new Input(change === "wrong owner" ? seen : concrete, readPassing)));
    if (change !== "arity") {
        actual.append(rows.inputs.add(new Input(change === "input" ? seen : type, change === "mode" ? readPassing : ownedPassing)));
    }
    const implementation = new CallSignature(rows.pool.run(actual), change !== "receiver", change === "result" ? seen : type,
        change === "access" ? readPassing : ownedPassing, change === "origins" ? new Id<ResultBinding>(1) : origins);
    return matchesRequirement(rows, seen, concrete, signature, implementation);
}
