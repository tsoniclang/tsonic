import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Call, SlotTarget } from "../../core/operations/call.js";
import type { Delivery } from "../../core/storage/delivery.js";
import type { DeliveryKey, ExternalKey } from "../../core/storage/key.js";
import type { CallSignature } from "../../core/storage/signature.js";
import type { Slot } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { kindCallable, kindMutex } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { BodyList } from "../rows/body-list.js";
import type { Entry } from "../rows/boundary.js";
import type { Program } from "../rows/program.js";
import type { TypeContents } from "../types/type-contents.js";

// Which types pass between the program and outside code. The first half goes out and the second comes in.
export class Outside {
    private graph: Graph;
    private marks: Uint32Vector;
    private readonly types: uint32;

    constructor(program: Program, bodies: BodyList, contents: TypeContents) {
        const types = program.types.count();
        this.types = types;
        this.graph = new Graph(types * 2);
        this.marks = zeros(types * 2);
        this.parts(program, contents);
        for (let position: uint32 = 0; position < program.rows.deliveries.count(); position += 1) {
            this.delivered(program, program.rows.deliveries.at(new Id<DeliveryKey>(position)));
        }
        for (let body: uint32 = 0; body < bodies.count; body += 1) this.calls(bodies.code(program, body));
        for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) {
            this.begin(program, program.rows.externals.at(new Id<ExternalKey>(position)).signature, 0);
        }
        for (let position: uint32 = 0; position < program.rows.entries.count(); position += 1) {
            const entry = program.rows.entries.at(new Id<Entry>(position));
            this.begin(program, program.rows.instances.at(entry.instance).signature, types);
        }
        this.graph.spread(this.marks);
    }

    // Whether the program can get a value of the type that it did not make.
    gives(type: TypeId): boolean { return this.marks.at(this.types + type.position) !== 0; }

    // A caller on either side may use a value of this type.
    crosses(type: TypeId): boolean { return this.marks.at(type.position) !== 0 || this.gives(type); }

    // The function takes its inputs on this side and gives its result on the other one.
    private begin(this: mut<Outside>, program: Program, signature: CallSignature, side: uint32): void {
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, position));
            this.marks.replace(side + input.type.position, 1);
            if (input.content.mutable()) this.marks.replace(this.types - side + input.type.position, 1);
        }
        this.marks.replace(this.types - side + signature.result.position, 1);
    }

    // Both go the same way.
    private along(this: mut<Outside>, from: uint32, to: uint32): void {
        this.graph.connect(from, to);
        this.graph.connect(this.types + from, this.types + to);
    }

    // They go opposite ways.
    private across(this: mut<Outside>, from: uint32, to: uint32): void {
        this.graph.connect(from, this.types + to);
        this.graph.connect(this.types + from, to);
    }

    private parts(this: mut<Outside>, program: Program, contents: TypeContents): void {
        const inside: borrow<Graph> = contents.named();
        for (let part: uint32 = 0; part < this.types; part += 1) {
            for (let edge = inside.first(part); edge !== 0; edge = inside.next(edge)) this.along(inside.target(edge), part);
            const type = new Id<TypeRow>(part);
            if (program.types.open(type)) continue;
            const kind = program.types.kind(type);
            if (kind.same(kindMutex) || program.rows.shared(type) || contents.changes(type)) this.across(part, part);
            if (!kind.same(kindCallable)) continue;
            this.along(part, program.types.resultType(type).position);
            for (let slot: uint32 = 0; slot < program.types.parameterCount(type); slot += 1) {
                const input = program.types.input(type, slot);
                this.across(part, input.type.position);
                if (input.access.mutable()) this.along(part, input.type.position);
            }
        }
    }

    // A library calls the functions of an interface value that it gets. The first input is the receiver.
    private delivered(this: mut<Outside>, program: Program, delivery: Delivery): void {
        const seen = delivery.seen.position;
        for (let position: uint32 = 0; position < delivery.functions.count; position += 1) {
            const signature = program.rows.instances.at(program.rows.pool.at(delivery.functions, position)).signature;
            this.graph.connect(seen, signature.result.position);
            for (let slot: uint32 = 1; slot < signature.inputs.count; slot += 1) {
                const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, slot));
                this.graph.connect(seen, this.types + input.type.position);
                if (input.content.mutable()) this.graph.connect(seen, input.type.position);
            }
        }
    }

    // The program calls those of an interface value that it gets.
    private calls(this: mut<Outside>, code: Verified): void {
        const rows: borrow<BodyRows> = code.body.rows;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const call = rows.operations.at(id).operation;
            if (!is<Call>(call) || !is<SlotTarget>(call.target)) continue;
            const receiver = rows.taken.at(rows.pool.at(call.inputs, 0));
            if (!is<Id<Slot>>(receiver)) continue;
            const seen = this.types + rows.slots.at(receiver).type.position;
            if (call.result !== null) this.graph.connect(seen, this.types + rows.slots.at(call.result).type.position);
            for (let slot: uint32 = 1; slot < call.inputs.count; slot += 1) {
                const value = rows.taken.at(rows.pool.at(call.inputs, slot));
                if (!is<Id<Slot>>(value)) continue;
                const input = rows.slots.at(value);
                this.graph.connect(seen, input.type.position);
                if (input.content.mutable()) this.graph.connect(seen, this.types + input.type.position);
            }
        }
    }
}
