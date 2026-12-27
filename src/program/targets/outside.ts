import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Call, SlotTarget } from "../../core/operations/call.js";
import type { ExternalKey } from "../../core/storage/key.js";
import type { Requirement } from "../../core/storage/layout.js";
import type { CallSignature } from "../../core/storage/signature.js";
import type { Slot } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { kindCallable, kindMutex, produces } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { DemandIndex } from "./selection/demand.js";
import type { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";
import type { TypeContents } from "../types/type-contents.js";

// Which types pass between the program and outside code. The first half goes out and the second comes in.
export class Outside {
    private graph: Graph;
    private marks: Uint32Vector;
    private readonly types: uint32;

    constructor(program: Program, bodies: BodyList, contents: TypeContents, selected: DemandIndex | null) {
        const types = program.types.count();
        this.types = types;
        this.graph = new Graph(types * 2);
        this.marks = zeros(types * 2);
        this.parts(program, contents);
        for (let position: uint32 = 0; position < program.rows.requirements.count(); position += 1) {
            this.through(program, program.requirement(new Id<Requirement>(position)).signature, 0);
        }
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            if (selected === null || selected.body(body)) this.calls(program, bodies.code(program, body));
        }
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = new Id<ExternalKey>(i);
            if (selected === null || selected.external(id)) this.begin(program, program.external(id).signature, 0);
        }
        for (let i: uint32 = 0; i < program.entries(); i += 1) {
            const id = program.entry(i).instance;
            if (selected === null || selected.entry(id)) this.begin(program, program.instance(id).signature, types);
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
            const input = program.input(program.at(signature.inputs, position));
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
            if (produces(kind)) this.along(part, program.types.argument(type, 0).position);
            if (!kind.same(kindCallable)) continue;
            this.along(part, program.types.resultType(type).position);
            for (let slot: uint32 = 0; slot < program.types.parameterCount(type); slot += 1) {
                const input = program.types.input(type, slot);
                this.across(part, input.type.position);
                if (input.access.mutable()) this.along(part, input.type.position);
            }
        }
    }

    // The result follows the interface. The other side supplies the arguments.
    private through(this: mut<Outside>, program: Program, signature: CallSignature, side: uint32): void {
        const seen = side + program.input(program.at(signature.inputs, 0)).type.position;
        this.graph.connect(seen, side + signature.result.position);
        for (let slot: uint32 = 1; slot < signature.inputs.count; slot += 1) {
            const input = program.input(program.at(signature.inputs, slot));
            this.graph.connect(seen, this.types - side + input.type.position);
            if (input.content.mutable()) this.graph.connect(seen, side + input.type.position);
        }
    }

    // A value received from outside gives the program a result only at a reached call.
    private calls(this: mut<Outside>, program: Program, code: Verified): void {
        const incoming = this.types;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const call = code.body.row(id).operation;
            if (!is<Call>(call)) continue;
            const target = call.target;
            if (!is<SlotTarget>(target)) continue;
            const receiver = code.body.taken(code.body.at(call.inputs, 0));
            if (!is<Id<Slot>>(receiver)) continue;
            const requirement = program.requirementAt(code.body.slot(receiver).type, target.position);
            this.through(program, program.requirement(requirement).signature, incoming);
        }
    }
}
