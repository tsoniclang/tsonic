import { Graph } from "@base/order/graph";
import type { BodyList } from "@program/rows/body-list";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, ExternalId, InstanceKey } from "@core/storage/key";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { Advance, Loop, Produce } from "@core/operations/control";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import { kindSequence, kindTask } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import type { HostInstances } from "./kernels.js";
import type { TakenNames } from "./taken.js";

// The module that steps and closes a frame by its number.
export const framesModule = "tsonic_frames";

// The frame of a body that waits or that gives a sequence.
export class FrameName implements ImplicitlyCopyable {
    // In `BodyList`.
    readonly body: uint32;
    // The module of the output with the frame.
    readonly module: ModuleId;
    // The struct, and the function with the code.
    readonly name: string;
    readonly step: string;
    run: string | null;
    inputs: string | null;
    // The task or the sequence that a call gives.
    readonly result: TypeId;

    constructor(body: uint32, module: ModuleId, name: string, step: string, result: TypeId) {
        this.body = body;
        this.module = module;
        this.name = name;
        this.step = step;
        this.run = null;
        this.inputs = null;
        this.result = result;
    }
}

// A function of native code whose result comes later. Its task has a frame of the runtime.
export class AnswerName implements ImplicitlyCopyable {
    readonly external: ExternalId;
    // The task that a call gives.
    readonly result: TypeId;
    readonly number: uint32;

    constructor(external: ExternalId, result: TypeId, number: uint32) {
        this.external = external;
        this.result = result;
        this.number = number;
    }
}

// A traversal through an erased handle can enter any selected producer of
// that type. Follow forwarding loops only when their producer can itself run.
function consumed(program: Program, order: OutputOrder, layout: Layout): Uint32Vector {
    let wanted = zeros(program.types.count());
    let forwards = new Graph(program.types.count());
    for (let i: uint32 = 0; i < order.bodies.count(); i += 1) {
        const body = order.bodies.at(i);
        const form = layout.bodies.form(program, body);
        const producer = form.yields && !form.waits;
        const code = layout.bodies.code(program, body);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (!is<Loop>(code.body.row(id).operation) || !layout.frames.walk(body, id, producer)) continue;
            const request = code.request(id);
            if (request === null) throw new Error("Expected a request at a consuming loop");
            const op = code.body.row(request).operation;
            if (!is<Advance>(op) || !is<Produce>(op.item)) throw new Error("Expected a sequence advance");
            const type = code.body.slot(op.source).type;
            if (layout.frames.walk(body, id, false)) wanted.replace(type.position, 1);
            else forwards.connect(layout.result(program, body).position, type.position);
        }
    }
    forwards.spread(wanted);
    return move(wanted);
}

// The frames of the program, with a number for each.
export class FrameNames {
    readonly answers: List<AnswerName>;
    private rows: List<FrameName>;
    private sources: Uint32Vector;
    // By body: its number, or zero.
    private positions: Uint32Vector;
    private hosts: Uint32Vector;

    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>, variants: HostInstances) {
        const bodies: borrow<BodyList> = layout.bodies;
        const runs = consumed(program, order, layout);
        this.rows = createList<FrameName>();
        this.positions = zeros(bodies.count);
        this.hosts = zeros(rowCount(program.kernels.hosts));
        for (let position: uint32 = 0; position < order.bodies.count(); position += 1) {
            const body = order.bodies.at(position);
            const form = bodies.form(program, body);
            if (!form.waits && !form.yields) continue;
            const module = order.homes.at(position);
            const closure = body >= bodies.instances;
            const arrow = new Id<ClosureKey>(closure ? body - bodies.instances : 0);
            const instance = closure ? program.closure(arrow).owner : new Id<InstanceKey>(body);
            const result = closure ? program.closure(arrow).signature.result : program.instance(instance).signature.result;
            const owner = program.instance(instance).name;
            for (let i: uint32 = 0; ; i += 1) {
                const host = variants.at(body, i);
                if (host === null && i !== 0) break;
                const name = names.free(module.position, concat(owner, "_frame"));
                const step = names.free(module.position, concat(owner, "_step"));
                let row = new FrameName(body, module, name, step, result);
                if (form.yields && !form.waits && runs.at(result.position) !== 0) {
                    row.run = names.free(module.position, concat(owner, "_run"));
                    row.inputs = names.free(module.position, concat(owner, "_inputs"));
                }
                appendRow(this.rows, row);
                if (i === 0) this.positions.replace(body, rowCount(this.rows));
                if (host === null) break;
                this.hosts.replace(host, rowCount(this.rows));
            }
        }
        this.sources = zeros(program.types.count());
        let answers = createList<AnswerName>();
        for (let position: uint32 = 0; position < order.externals.count(); position += 1) {
            const id = order.externals.at(position);
            const result = program.external(id).signature.result;
            if (program.types.kind(result).same(kindSequence)) this.sources.replace(result.position, 1);
            if (!program.types.kind(result).same(kindTask)) continue;
            const number = rowCount(this.rows) + rowCount(answers) + 1;
            appendRow(answers, new AnswerName(id, result, number));
        }
        this.answers = move(answers);
    }

    // The number of the frame for the result of a function of native code, or null if it gives no task.
    answer(id: ExternalId): uint32 | null {
        for (let position: uint32 = 0; position < rowCount(this.answers); position += 1) {
            const row = rowAt(this.answers, position);
            if (row.external.same(id)) return row.number;
        }
        return null;
    }

    count(): uint32 { return rowCount(this.rows); }
    row(position: uint32): borrow<FrameName, this> { return rowAt(this.rows, position); }
    has(body: uint32): boolean { return this.positions.at(body) !== 0; }

    at(body: uint32): borrow<FrameName, this> {
        const position = this.positions.at(body);
        if (position === 0) throw new Error("A body without a frame");
        return this.row(position - 1);
    }

    // The number of the frame of a body. The first one has 1.
    number(body: uint32, host: uint32 | null): uint32 {
        const number = host === null ? this.positions.at(body) : this.hosts.at(host);
        if (number === 0) throw new Error("A body without a selected frame");
        return number;
    }

    // Whether the loop has a frame to step.
    stepped(layout: Layout): boolean {
        if (rowCount(this.answers) !== 0) return true;
        for (let position: uint32 = 0; position < this.count(); position += 1) if (layout.looped(this.row(position).body)) return true;
        return false;
    }

    nativeSource(type: TypeId): boolean { return this.sources.at(type.position) !== 0; }

    // The generators of a type of a sequence.
    of(type: TypeId): List<uint32> {
        let result = createList<uint32>();
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            const row = this.row(position);
            if (row.result.same(type)) appendRow(result, position);
        }
        return move(result);
    }
}
