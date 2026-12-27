import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import type { DeliveryKey, ExternalKey } from "../../core/storage/key.js";
import type { Requirement } from "../../core/storage/layout.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { CallSignature } from "../../core/storage/signature.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { kindCallable, kindShared, kindWeak } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { BodyList } from "../rows/body-list.js";
import type { Entry } from "../rows/boundary.js";
import type { Program } from "../rows/program.js";
import { TypeContents } from "../types/type-contents.js";

// Whether an owner of a `Shared` can reach another thread. No operation of the language starts one, so only a value that code
// outside of the program gets or gives can do that.
export class SharedOwners {
    // From a type to everything that can be reached from a value of it.
    private inside: Graph;
    // One for a type of which code outside of the program can have a value.
    private outside: Uint32Vector;
    // By payload: one if a `Shared` or a `Weak` with it can be there.
    private crossing: Uint32Vector;

    constructor(program: Program, bodies: BodyList) {
        const count = program.types.count();
        this.inside = new Graph(count);
        this.outside = zeros(count);
        this.crossing = zeros(count);
        this.types(program);
        this.interfaces(program);
        for (let body: uint32 = 0; body < bodies.count; body += 1) this.closures(program, bodies, body);
        this.boundary(program);
        this.inside.spread(this.outside);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (this.outside.at(position) === 0) continue;
            const type = new Id<TypeRow>(position);
            const kind = program.types.kind(type);
            if (kind.same(kindShared) || kind.same(kindWeak)) this.crossing.replace(program.types.argument(type, 0).position, 1);
        }
    }

    // Whether code outside of the program can have a value of this type.
    reached(type: TypeId): boolean { return this.outside.at(type.position) !== 0; }

    // Whether owners of a `Shared` or a `Weak` with this payload can be on several threads.
    cross(payload: TypeId): boolean { return this.crossing.at(payload.position) !== 0; }

    private types(this: mut<SharedOwners>, program: Program): void {
        const contents = new TypeContents(program);
        const named: borrow<Graph> = contents.named();
        for (let part: uint32 = 0; part < named.count(); part += 1) {
            for (let edge = named.first(part); edge !== 0; edge = named.next(edge)) this.inside.connect(named.target(edge), part);
        }
        // A library that gets a function also gets its result, and has the values that it gives to it.
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (!program.types.kind(type).same(kindCallable)) continue;
            this.inside.connect(position, program.types.resultType(type).position);
            for (let input: uint32 = 0; input < program.types.parameterCount(type); input += 1) {
                this.inside.connect(position, program.types.parameterType(type, input).position);
            }
        }
    }

    // Outside code can own either side of every slot. Only the concrete classes depend on deliveries.
    private interfaces(this: mut<SharedOwners>, program: Program): void {
        for (let position: uint32 = 0; position < program.rows.deliveries.count(); position += 1) {
            const delivery = program.rows.deliveries.at(new Id<DeliveryKey>(position));
            this.inside.connect(delivery.seen.position, delivery.concrete.position);
        }
        for (let position: uint32 = 0; position < program.rows.requirements.count(); position += 1) {
            const signature = program.rows.requirements.at(new Id<Requirement>(position)).signature;
            const seen = program.rows.inputs.at(program.rows.pool.at(signature.inputs, 0)).type.position;
            this.inside.connect(seen, signature.result.position);
            for (let input: uint32 = 1; input < signature.inputs.count; input += 1) {
                this.inside.connect(seen, program.rows.inputs.at(program.rows.pool.at(signature.inputs, input)).type.position);
            }
        }
    }

    // Behind a function type there is what each arrow of the type has captured, also by loan.
    private closures(this: mut<SharedOwners>, program: Program, bodies: BodyList, body: uint32): void {
        const rows: borrow<BodyRows> = bodies.code(program, body).body.rows;
        const allOperations = rows.operations.count();
        for (let position: uint32 = 0; position < allOperations; position += 1) {
            const build = rows.operations.at(new Id<OperationRow>(position)).operation;
            if (!is<ClosureBuild>(build)) continue;
            const type = rows.slots.at(build.result).type.position;
            for (let capture: uint32 = 0; capture < build.captures.count; capture += 1) {
                const value = rows.captures.at(rows.pool.at(build.captures, capture)).value;
                this.inside.connect(type, rows.slots.at(value).type.position);
            }
        }
    }

    private signature(this: mut<SharedOwners>, program: Program, signature: CallSignature): void {
        this.outside.replace(signature.result.position, 1);
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            this.outside.replace(program.rows.inputs.at(program.rows.pool.at(signature.inputs, position)).type.position, 1);
        }
    }

    // What libraries and native files get and give, and what callers of an exported function do.
    private boundary(this: mut<SharedOwners>, program: Program): void {
        for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) {
            const external = program.rows.externals.at(new Id<ExternalKey>(position));
            this.signature(program, external.signature);
            const owner = external.application.owner;
            if (owner !== null) this.outside.replace(owner.position, 1);
            const actuals = external.application.actuals;
            for (let actual: uint32 = 0; actual < actuals.count; actual += 1) this.outside.replace(program.rows.pool.at(actuals, actual).position, 1);
        }
        for (let position: uint32 = 0; position < program.rows.entries.count(); position += 1) {
            const entry = program.rows.entries.at(new Id<Entry>(position));
            this.signature(program, program.rows.instances.at(entry.instance).signature);
        }
    }
}
