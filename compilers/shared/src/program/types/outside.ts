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
import { kindAsyncSequence, kindCallable, kindTask, produces } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { DemandIndex } from "../rows/demand.js";
import type { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";
import type { TypeContents } from "./type-contents.js";

// Which types pass between the program and outside code. The first half goes out and the second comes in.
export class Outside {
    private graph: Graph;
    private marks: Uint32Vector;
    private supplied: Uint32Vector;
    private kept: Uint32Vector;
    private readonly types: uint32;
    private independent: boolean;

    constructor(program: Program, bodies: BodyList, contents: TypeContents, selected: DemandIndex | null) {
        const types = program.types.count();
        this.types = types;
        this.independent = false;
        this.graph = new Graph(types * 2);
        this.marks = zeros(types * 2);
        this.kept = zeros(types * 2);
        this.supplied = zeros(types * 2);
        this.parts(program, contents);
        for (let position: uint32 = 0; position < program.rows.requirements.count(); position += 1) {
            this.through(program, program.requirement(new Id<Requirement>(position)).signature, 0);
        }
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            if (selected === null || selected.body(body)) {
                this.calls(program, bodies.code(program, body));
            }
        }
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = new Id<ExternalKey>(i);
            if (selected !== null && !selected.external(id)) {
                continue;
            }
            const operation = program.external(id);
            this.begin(program, operation.signature, 0, operation.opaque);
            for (let slot: uint32 = 0; slot < operation.signature.inputs.count; slot += 1) {
                if (!operation.rules.input(slot).retained) {
                    continue;
                }
                const type = program.input(program.at(operation.signature.inputs, slot)).type;
                this.kept.replace(type.position, 1);
            }
        }
        for (let i: uint32 = 0; i < program.entries(); i += 1) {
            const id = program.entry(i).instance;
            if (selected === null || selected.entry(id)) {
                this.begin(program, program.instance(id).signature, types, null);
            }
        }
        // The adapter supplies callbacks and owns the returned rights in both handoffs.
        const install = selected === null ? program.driverRoots.install : selected.driver.install;
        if (install !== null) {
            this.begin(program, program.instance(install).signature, types, null);
        }
        const frame = selected === null ? program.driverRoots.frame : selected.driver.frame;
        if (frame !== null) {
            this.begin(program, program.instance(frame).signature, types, null);
        }
        this.graph.spread(this.supplied);
        // Private captures matter for crossing and retention, but a caller
        // cannot reach them through the function's calling convention.
        this.storedParts(program, contents, true);
        this.graph.spread(this.marks);
        this.retention(program);
    }

    // Even a callback used only during the call can hand a result to the platform.
    private retention(this: mut<Outside>, program: Program): void {
        for (let position: uint32 = 0; position < this.types; position += 1) {
            if (this.marks.at(this.types + position) !== 0) {
                this.kept.replace(this.types + position, 1);
            }
            if (this.marks.at(position) === 0) {
                continue;
            }
            const type = new Id<TypeRow>(position);
            const kind = program.types.kind(type);
            if (kind.same(kindCallable)) {
                this.kept.replace(program.types.resultType(type).position, 1);
            } else if (kind.same(kindTask) || kind.same(kindAsyncSequence)) {
                this.independent = true;
            }
        }
        for (let i: uint32 = 0; i < program.rows.requirements.count(); i += 1) {
            const signature = program.requirement(new Id<Requirement>(i)).signature;
            const receiver = program.input(program.at(signature.inputs, 0)).type;
            if (this.marks.at(receiver.position) !== 0) {
                this.kept.replace(signature.result.position, 1);
            }
        }
        this.graph.spread(this.kept);
    }

    // An outside caller can drive a task or cursor returned to it, including
    // one nested in another result. A child awaited locally never crosses.
    taskRoot(): boolean {
        return this.independent;
    }

    retained(type: TypeId): boolean {
        return this.kept.at(type.position) !== 0;
    }

    // Whether the program can get a value of the type that it did not make.
    gives(type: TypeId): boolean {
        return this.marks.at(this.types + type.position) !== 0;
    }

    supplies(type: TypeId): boolean {
        return this.supplied.at(this.types + type.position) !== 0;
    }

    // A caller on either side may use a value of this type.
    crosses(type: TypeId): boolean {
        return this.marks.at(type.position) !== 0 || this.gives(type);
    }

    private seed(this: mut<Outside>, index: uint32, visible: boolean): void {
        this.marks.replace(index, 1);
        if (visible) {
            this.supplied.replace(index, 1);
        }
    }

    // The function takes its inputs on this side and gives its result on the other one.
    private begin(
        this: mut<Outside>,
        program: Program,
        signature: CallSignature,
        side: uint32,
        opaque: Uint32Vector | null,
    ): void {
        const back = this.types - side;
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            const input = program.input(program.at(signature.inputs, position));
            const visible = opaque === null || opaque.at(position) === 0;
            this.seed(side + input.type.position, visible);
            if (input.content.mutable()) {
                this.seed(back + input.type.position, visible);
            }
        }
        this.seed(back + signature.result.position, opaque === null || opaque.at(signature.inputs.count) === 0);
        if (side === this.types) {
            this.kept.replace(signature.result.position, 1);
        }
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

    private storedParts(this: mut<Outside>, program: Program, contents: TypeContents, environments: boolean): void {
        const inside: borrow<Graph> = contents.named();
        for (let part: uint32 = 0; part < this.types; part += 1) {
            for (let edge = inside.first(part); edge !== 0; edge = inside.next(edge)) {
                const parent = inside.target(edge);
                if (program.types.kind(new Id<TypeRow>(parent)).same(kindCallable) === environments) {
                    this.along(parent, part);
                }
            }
        }
    }

    private parts(this: mut<Outside>, program: Program, contents: TypeContents): void {
        this.storedParts(program, contents, false);
        for (let part: uint32 = 0; part < this.types; part += 1) {
            const type = new Id<TypeRow>(part);
            if (program.types.open(type)) {
                continue;
            }
            const kind = program.types.kind(type);
            if (program.rows.shared(type) || contents.changes(type)) {
                this.across(part, part);
            }
            if (produces(kind)) {
                this.along(part, program.types.argument(type, 0).position);
            }
            if (!kind.same(kindCallable)) {
                continue;
            }
            this.along(part, program.types.resultType(type).position);
            for (let slot: uint32 = 0; slot < program.types.parameterCount(type); slot += 1) {
                const input = program.types.input(type, slot);
                this.across(part, input.type.position);
                if (input.access.mutable()) {
                    this.along(part, input.type.position);
                }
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
            if (input.content.mutable()) {
                this.graph.connect(seen, side + input.type.position);
            }
        }
    }

    // A value received from outside gives the program a result only at a reached call.
    private calls(this: mut<Outside>, program: Program, code: Verified): void {
        const incoming = this.types;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const call = code.body.row(id).operation;
            if (!is<Call>(call)) {
                continue;
            }
            const target = call.target;
            if (!is<SlotTarget>(target)) {
                continue;
            }
            const receiver = code.body.taken(code.body.at(call.inputs, 0));
            if (!is<Id<Slot>>(receiver)) {
                continue;
            }
            const requirement = program.requirementAt(code.body.slot(receiver).type, target.position);
            this.through(program, program.requirement(requirement).signature, incoming);
        }
    }
}
