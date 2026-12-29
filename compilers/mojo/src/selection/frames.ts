import { PairIndex } from "@base/identity/pair-index";
import { IdList } from "@base/identity/list";
import { Call } from "@core/operations/call";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { frameBody } from "@program/targets/control/frames";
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

// Invert the supplied traversal at its creator. One body can also be
// emitted as a request frame with different grants. No origin search.
class Rounds {
    private ordinary: PairIndex;
    private running: PairIndex;
    private wanted: Uint32Vector;
    private readonly count: uint32;

    constructor(program: Program, order: OutputOrder, layout: Layout) {
        this.ordinary = new PairIndex();
        this.running = new PairIndex();
        this.count = program.types.count();
        this.wanted = zeros(this.count * 2);
        let forwards = new Graph(this.count * 2);
        for (let i: uint32 = 0; i < order.bodies.count(); i += 1) {
            this.read(program, layout, order.bodies.at(i), forwards);
        }
        forwards.spread(this.wanted);
    }

    private read(this: mut<Rounds>, program: Program, layout: Layout, body: uint32, forwards: mut<Graph>): void {
        const form = layout.bodies.form(program, body);
        const producer = form.yields && !form.waits;
        const code = layout.bodies.code(program, body);
        let loops = new IdList<OperationRow>();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Loop>(op) && layout.frames.walk(body, id, producer)) {
                loops.append(id);
            }
            if (!is<Call>(op)) {
                continue;
            }
            const loop = layout.frames.traversal(body, id, producer);
            if (loop === null) {
                continue;
            }
            const maker = frameBody(program, layout.bodies, op);
            if (maker === null) {
                throw new Error("Missing traversal body");
            }
            if (producer) {
                this.running.insert(body, loop.position, maker);
            }
            if (!producer || layout.frames.traversal(body, id, false) !== null) {
                this.ordinary.insert(body, loop.position, maker);
            }
        }
        for (let i: uint32 = 0; i < loops.count(); i += 1) {
            const loop = loops.at(i);
            const request = code.request(loop);
            if (request === null) {
                throw new Error("Expected a request at a consuming loop");
            }
            const op = code.body.row(request).operation;
            if (!is<Advance>(op) || !is<Produce>(op.item)) {
                throw new Error("Expected a sequence advance");
            }
            const type = code.body.slot(op.source).type.position;
            if (layout.frames.walk(body, loop, false)) {
                this.wanted.replace(type, 1);
                if (this.direct(body, loop, false) === null) {
                    this.wanted.replace(this.count + type, 1);
                }
            } else {
                const outer = layout.result(program, body).position;
                forwards.connect(outer, type);
                if (this.direct(body, loop, true) === null) {
                    forwards.connect(outer, this.count + type);
                }
            }
        }
    }

    direct(body: uint32, loop: OperationId, running: boolean): uint32 | null {
        if (running) {
            return this.running.lookup(body, loop.position);
        }
        return this.ordinary.lookup(body, loop.position);
    }

    consumed(type: TypeId): boolean {
        return this.wanted.at(type.position) !== 0;
    }
    indirect(type: TypeId): boolean {
        return this.wanted.at(this.count + type.position) !== 0;
    }
}

// The two origin arguments of each step and input type.
export class FrameOrigins {
    reads: Uint32Vector;
    changes: Uint32Vector;

    constructor(count: uint32) {
        this.reads = zeros(count * 2);
        this.changes = zeros(count * 2);
    }

    // Each body has a step record and possibly a smaller record for its inputs.
    index(body: uint32, inputs: boolean): uint32 {
        return inputs ? body * 2 + 1 : body * 2;
    }
    reading(body: uint32, inputs: boolean): boolean {
        return this.reads.at(this.index(body, inputs)) !== 0;
    }
    changing(body: uint32, inputs: boolean): boolean {
        return this.changes.at(this.index(body, inputs)) !== 0;
    }
}

// The frames of the program, with a number for each.
export class FrameNames {
    origins: FrameOrigins;
    readonly answers: List<AnswerName>;
    readonly rounds: Rounds;
    private rows: List<FrameName>;
    private sources: Uint32Vector;
    // By body: its number, or zero.
    private positions: Uint32Vector;
    private hosts: Uint32Vector;

    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>, variants: HostInstances) {
        const bodies: borrow<BodyList> = layout.bodies;
        this.origins = new FrameOrigins(0);
        this.rounds = new Rounds(program, order, layout);
        this.rows = createList<FrameName>();
        this.positions = zeros(bodies.count);
        this.hosts = zeros(rowCount(program.kernels.hosts));
        for (let position: uint32 = 0; position < order.bodies.count(); position += 1) {
            const body = order.bodies.at(position);
            const form = bodies.form(program, body);
            if (!form.waits && !form.yields) {
                continue;
            }
            const module = order.homes.at(position);
            const closure = body >= bodies.instances;
            const arrow = new Id<ClosureKey>(closure ? body - bodies.instances : 0);
            const instance = closure ? program.closure(arrow).owner : new Id<InstanceKey>(body);
            const result = closure
                ? program.closure(arrow).signature.result
                : program.instance(instance).signature.result;
            const owner = program.instance(instance).name;
            for (let i: uint32 = 0; ; i += 1) {
                const host = variants.at(body, i);
                if (host === null && i !== 0) {
                    break;
                }
                const name = names.free(module.position, concat(owner, "_frame"));
                const step = names.free(module.position, concat(owner, "_step"));
                let row = new FrameName(body, module, name, step, result);
                if (form.yields && !form.waits && this.rounds.consumed(result)) {
                    row.run = names.free(module.position, concat(owner, "_run"));
                    row.inputs = names.free(module.position, concat(owner, "_inputs"));
                }
                appendRow(this.rows, row);
                if (i === 0) {
                    this.positions.replace(body, rowCount(this.rows));
                }
                if (host === null) {
                    break;
                }
                this.hosts.replace(host, rowCount(this.rows));
            }
        }
        this.sources = zeros(program.types.count());
        let answers = createList<AnswerName>();
        for (let position: uint32 = 0; position < order.externals.count(); position += 1) {
            const id = order.externals.at(position);
            const role = program.external(id).rules.effects.runtime;
            if (
                role !== null &&
                (role === "task.suspend" || role === "task.spawn" || role === "thread.spawn" || role === "thread.join")
            ) {
                continue;
            }
            const result = program.external(id).signature.result;
            if (program.types.kind(result).same(kindSequence)) {
                this.sources.replace(result.position, 1);
            }
            if (!program.types.kind(result).same(kindTask)) {
                continue;
            }
            const number = rowCount(this.rows) + rowCount(answers) + 1;
            appendRow(answers, new AnswerName(id, result, number));
        }
        this.answers = move(answers);
    }

    // The number of the frame for the result of a function of native code, or null if it gives no task.
    answer(id: ExternalId): uint32 | null {
        for (let position: uint32 = 0; position < rowCount(this.answers); position += 1) {
            const row = rowAt(this.answers, position);
            if (row.external.same(id)) {
                return row.number;
            }
        }
        return null;
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    row(position: uint32): borrow<FrameName, this> {
        return rowAt(this.rows, position);
    }
    has(body: uint32): boolean {
        return this.positions.at(body) !== 0;
    }

    at(body: uint32): borrow<FrameName, this> {
        const position = this.positions.at(body);
        if (position === 0) {
            throw new Error("A body without a frame");
        }
        return this.row(position - 1);
    }

    // The number of the frame of a body. The first one has 1.
    number(body: uint32, host: uint32 | null): uint32 {
        const number = host === null ? this.positions.at(body) : this.hosts.at(host);
        if (number === 0) {
            throw new Error("A body without a selected frame");
        }
        return number;
    }

    // Whether the loop has a frame to step.
    stepped(layout: Layout): boolean {
        if (rowCount(this.answers) !== 0) {
            return true;
        }
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            if (layout.looped(this.row(position).body)) {
                return true;
            }
        }
        return false;
    }

    nativeSource(type: TypeId): boolean {
        return this.sources.at(type.position) !== 0;
    }

    // The generators of a type of a sequence.
    of(type: TypeId): List<uint32> {
        let result = createList<uint32>();
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            const row = this.row(position);
            if (row.result.same(type)) {
                appendRow(result, position);
            }
        }
        return move(result);
    }
}
