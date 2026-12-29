import { cloneOf, MachineTarget } from "../../../src/core/operations/machine.js";
// A search from the one entry that was called. Selection also includes bodies needed to build tables and function
// values. Only a call or release can visit one of those bodies here.
import { Id } from "../../../src/base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import { Graph } from "../../../src/base/order/graph.js";
import type { BodyRows } from "../../../src/core/bodies/body.js";
import type { Action } from "../../../src/core/bodies/release.js";
import { endType } from "../../../src/core/bodies/uses.js";
import { ClosureBuild, InterfaceBuild } from "../../../src/core/operations/build.js";
import {
    bodyOfTarget,
    Call,
    elementUse,
    externalOfTarget,
    SlotTarget,
    ValueTarget,
} from "../../../src/core/operations/call.js";
import { Yield } from "../../../src/core/operations/control.js";
import { CallableConstant, type Constant } from "../../../src/core/storage/constant.js";
import { type ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import { type Cleanup, partType } from "../../../src/core/storage/layout.js";
import type { Taken } from "../../../src/core/storage/place.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import type { BodyList } from "../../../src/program/rows/body-list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { written } from "../../../src/program/rows/order.js";
import type { Program } from "../../../src/program/rows/program.js";
import { Nodes } from "../../../src/program/targets/selection/dispatch.js";
import { Selection } from "../../../src/program/targets/selection/selection.js";
import type { TypeId } from "../../../src/types/rows/type-rows.js";

function valueType(program: Program, rows: BodyRows, value: Taken): TypeId | null {
    if (is<Id<Slot>>(value)) {
        return rows.slots.at(value).type;
    }
    const constant = program.rows.constants.at(value);
    return is<CallableConstant>(constant) ? constant.type : null;
}

class Calls {
    readonly nodes: Nodes;
    graph: Graph;

    constructor(program: Program, bodies: BodyList) {
        const nodes = new Nodes(program, bodies);
        this.nodes = nodes;
        this.graph = new Graph(nodes.count);
    }

    private value(this: mut<Calls>, body: uint32, type: TypeId | null): void {
        if (type !== null) {
            this.graph.connect(body, this.nodes.value(type));
        }
    }

    private call(this: mut<Calls>, program: Program, rows: BodyRows, body: uint32, call: Call): void {
        const target = call.target;
        const direct = bodyOfTarget(target);
        const outside = externalOfTarget(target);
        if (direct !== null) {
            const number = is<Id<InstanceKey>>(direct)
                ? direct.position
                : program.rows.instances.count() + direct.position;
            this.graph.connect(body, number);
        } else if (outside !== null) {
            this.graph.connect(body, this.nodes.external(outside));
        } else if (is<ValueTarget>(target)) {
            this.value(body, valueType(program, rows, target.callee));
        } else if (is<SlotTarget>(target)) {
            const type = valueType(program, rows, rows.taken.at(rows.pool.at(call.inputs, 0)));
            if (type !== null) {
                this.graph.connect(body, this.nodes.requirement(program.rows.requirementAt(type, target.position)));
            }
        } else if (is<MachineTarget>(target)) {
            const elements = elementUse(target);
            if (elements !== null && elements.use.releases) {
                this.graph.connect(body, this.nodes.release(elements.type));
            }
            const clone = cloneOf(target.operation);
            if (clone !== null) {
                this.graph.connect(body, clone.position);
            }
        }
    }

    // A table row can supply its own member only. An arrow is a possible target of a call of its function type.
    private table(this: mut<Calls>, program: Program, build: InterfaceBuild): void {
        const delivery = program.rows.deliveries.at(build.delivery);
        if (build.access.owned()) {
            this.graph.connect(this.nodes.release(delivery.seen), this.nodes.release(delivery.concrete));
        }
        for (let i: uint32 = 0; i < delivery.functions.count; i += 1) {
            const member = program.rows.requirementAt(delivery.seen, i);
            this.graph.connect(this.nodes.requirement(member), program.rows.pool.at(delivery.functions, i).position);
        }
    }

    private closure(this: mut<Calls>, rows: BodyRows, bodies: BodyList, build: ClosureBuild): void {
        const type = rows.slots.at(build.result).type;
        this.graph.connect(this.nodes.value(type), bodies.closure(build.body));
        for (let i: uint32 = 0; i < build.captures.count; i += 1) {
            const value = rows.captures.at(rows.pool.at(build.captures, i)).value;
            if (is<Id<Slot>>(value) && rows.slots.at(value).content.owned()) {
                this.graph.connect(this.nodes.release(type), this.nodes.release(rows.slots.at(value).type));
            }
        }
    }

    body(this: mut<Calls>, program: Program, bodies: BodyList, body: uint32): void {
        const code = bodies.code(program, body);
        const rows: borrow<BodyRows> = code.body.rows;
        const order = written(rows, code.body.root);
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            if (!code.reached(order.at(i))) {
                continue;
            }
            const op = rows.operations.at(order.at(i)).operation;
            if (is<Call>(op)) {
                this.call(program, rows, body, op);
            } else if (is<InterfaceBuild>(op)) {
                this.table(program, op);
            } else if (is<ClosureBuild>(op)) {
                this.closure(rows, bodies, op);
            } else if (is<Yield>(op) && is<Id<Slot>>(op.value)) {
                const item = rows.slots.at(op.value);
                if (item.content.owned()) {
                    this.graph.connect(body, this.nodes.release(item.type));
                }
            }
        }
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const type = endType(code.body, code.facts, code.action(new Id<Action>(i)).work);
            if (type !== null) {
                this.graph.connect(body, this.nodes.release(type));
            }
        }
        const result = code.body.result;
        if (bodies.form(program, body).waits && result !== null && result.content.owned()) {
            this.graph.connect(body, this.nodes.release(result.type));
        }
    }

    suppliers(this: mut<Calls>, program: Program, available: Selection): void {
        for (let i: uint32 = 0; i < program.rows.constants.count(); i += 1) {
            const id = new Id<Constant>(i);
            if (!available.index.constant(id)) {
                continue;
            }
            const row = program.value(id);
            if (!is<CallableConstant>(row)) {
                continue;
            }
            const target = row.target;
            if (is<Id<InstanceKey>>(target)) {
                if (available.index.body(available.bodies.instance(target))) {
                    this.graph.connect(this.nodes.value(row.type), target.position);
                }
            } else {
                this.graph.connect(this.nodes.value(row.type), this.nodes.external(target));
            }
        }
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = new Id<ExternalKey>(i);
            if (!available.index.external(id)) {
                continue;
            }
            const inputs = program.rows.externals.at(id).signature.inputs;
            for (let j: uint32 = 0; j < inputs.count; j += 1) {
                const input = program.rows.inputs.at(program.rows.pool.at(inputs, j));
                if (input.content.owned()) {
                    this.graph.connect(this.nodes.external(id), this.nodes.release(input.type));
                }
            }
        }
        for (let i: uint32 = 0; i < program.rows.cleanups.count(); i += 1) {
            const row = program.rows.cleanups.at(new Id<Cleanup>(i));
            const from = this.nodes.release(row.type);
            if (row.hook !== null) {
                this.graph.connect(from, row.hook.position);
            }
            for (let j: uint32 = 0; j < row.parts.count; j += 1) {
                const part = program.rows.parts.at(program.rows.pool.at(row.parts, j));
                this.graph.connect(from, this.nodes.release(partType(part)));
            }
        }
    }
}

export function invoked(program: Program, bodies: BodyList, entry: Entry): Uint32Vector {
    let entries = createList<Entry>();
    appendRow(entries, entry);
    const available = new Selection(program, move(entries));
    let calls = new Calls(program, bodies);
    calls.suppliers(program, available);
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        if (available.index.body(i)) {
            calls.body(program, bodies, i);
        }
    }
    let marks = zeros(calls.graph.count());
    marks.replace(bodies.instance(entry.instance), 1);
    calls.graph.spread(marks);
    marks.truncate(bodies.count);
    return move(marks);
}
