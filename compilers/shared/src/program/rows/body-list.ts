import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body, TemplateTypes } from "../../core/bodies/body.js";
import type { BodyForm } from "../../core/bodies/function.js";
import type { BodyId, ClosureId, ClosureKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import { isResult, type Slot, type SlotId } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Error, type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Program } from "./program.js";

// All bodies of a program under one number: first the instances, then the closures.
export class BodyList {
    readonly instances: uint32;
    readonly count: uint32;

    constructor(program: Program) {
        this.instances = program.rows.instances.count();
        this.count = this.instances + program.rows.closures.count();
    }

    instance(id: InstanceId): uint32 {
        return id.position;
    }
    closure(id: ClosureId): uint32 {
        return this.instances + id.position;
    }

    identity(body: uint32): BodyId {
        return body < this.instances ? new Id<InstanceKey>(body) : new Id<ClosureKey>(body - this.instances);
    }

    code(program: Program, body: uint32): borrow<Verified, program> {
        if (body < this.instances) {
            return program.rows.instances.at(new Id<InstanceKey>(body)).code;
        }
        return program.rows.closures.at(new Id<ClosureKey>(body - this.instances)).code;
    }

    written(program: Program, body: uint32): borrow<Verified, program> {
        if (program.rows.proofOf.count() === 0) {
            return this.code(program, body);
        }
        let owner = body;
        let path: uint32 = 0;
        if (body >= this.instances) {
            const arrow = program.closure(new Id<ClosureKey>(body - this.instances));
            const open: borrow<TemplateTypes | null> = arrow.code.body.rows.template;
            if (open === null) {
                return this.code(program, body);
            }
            owner = arrow.owner.position;
            path = open.path;
        }
        const root = program.rows.proofOf.lookup(owner, 0);
        if (root === null) {
            return this.code(program, body);
        }
        const position = program.rows.writtenAt.lookup(root, path);
        if (position !== null) {
            return program.rows.written.at(new Id<Verified>(position));
        }
        if (path === 0) {
            return this.code(program, root);
        }
        const closure = program.rows.proofOf.lookup(root, path);
        if (closure === null || program.rows.writtenAt.lookup(root, 0) !== null) {
            throw new Error("Missing arrow in a joined proof");
        }
        return this.code(program, this.instances + closure);
    }

    form(program: Program, body: uint32): BodyForm {
        if (body < this.instances) {
            return program.rows.instances.at(new Id<InstanceKey>(body)).form;
        }
        return program.rows.closures.at(new Id<ClosureKey>(body - this.instances)).form;
    }
}

// One number for each slot of each body. All result slots of a body have one number, that of its result.
export class SlotSpace {
    private bases: Uint32Vector;
    // For each number of a result slot one more than that of the result, or zero.
    private shared: Uint32Vector;
    readonly count: uint32;

    constructor(program: Program, bodies: BodyList) {
        this.bases = zeros(bodies.count);
        let next: uint32 = 0;
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            this.bases.replace(body, next);
            next += bodies.code(program, body).body.rows.slots.count() + 1;
        }
        this.count = next;
        this.shared = zeros(next);
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const base = this.bases.at(body);
            this.share(bodies.code(program, body).body, base);
        }
    }

    private share(this: mut<SlotSpace>, body: Body, base: uint32): void {
        const count = body.rows.slots.count();
        for (let position: uint32 = 0; position < count; position += 1) {
            if (isResult(body.rows.slots.at(new Id<Slot>(position)))) {
                this.shared.replace(base + position, base + count + 1);
            }
        }
    }

    at(body: uint32, slot: SlotId): uint32 {
        const own = this.bases.at(body) + slot.position;
        const result = this.shared.at(own);
        return result === 0 ? own : result - 1;
    }

    // The number of what the body gives.
    result(program: Program, bodies: BodyList, body: uint32): uint32 {
        return this.bases.at(body) + bodies.code(program, body).body.rows.slots.count();
    }

    // The slot at a position of the inputs or captures of a body.
    listed(program: Program, bodies: BodyList, body: uint32, capture: boolean, position: uint32): uint32 {
        const code: borrow<Body> = bodies.code(program, body).body;
        const run = capture ? code.captures : code.inputs;
        return this.at(body, code.rows.pool.at<Slot>(run, position));
    }
}
