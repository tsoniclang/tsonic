// Part 24 §2. One delivery index for the selected bodies and values.
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Body } from "../../../core/bodies/body.js";
import { ClosureBuild, Widen } from "../../../core/operations/build.js";
import { CallableConstant, type Constant } from "../../../core/storage/constant.js";
import { type DeliveryKey, type ExternalId, InstanceKey } from "../../../core/storage/key.js";
import type { Requirement } from "../../../core/storage/layout.js";
import type { Taken } from "../../../core/storage/place.js";
import type { Slot } from "../../../core/storage/slot.js";
import { type ImplicitlyCopyable, is, move, type uint32 } from "../../../platform/core.js";
import { kindCallable } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { DemandIndex } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";

// The numbers of the nodes: first the bodies, then for each type its release and the call of a function value, then the
// constants, the external functions and the requirements of the interfaces.
export class Nodes implements ImplicitlyCopyable {
    private readonly bodies: uint32;
    private readonly types: uint32;
    private readonly constants: uint32;
    private readonly externals: uint32;
    private readonly perType: uint32;
    readonly native: uint32;
    readonly count: uint32;

    constructor(program: Program, bodies: BodyList) {
        const types = program.types.count();
        this.bodies = bodies.count;
        this.perType = types;
        this.types = bodies.count + types * 2;
        this.constants = this.types + program.values();
        this.externals = this.constants + program.externals();
        this.native = this.externals + program.rows.requirements.count();
        this.count = this.native + 1;
    }

    release(type: TypeId): uint32 {
        return this.bodies + type.position;
    }
    value(type: TypeId): uint32 {
        return this.bodies + this.perType + type.position;
    }
    constant(id: Id<Constant>): uint32 {
        return this.types + id.position;
    }
    external(id: ExternalId): uint32 {
        return this.constants + id.position;
    }
    requirement(id: Id<Requirement>): uint32 {
        return this.externals + id.position;
    }
}

export function valueType(program: Program, rows: Body, value: Taken): TypeId | null {
    if (is<Id<Slot>>(value)) {
        return rows.slot(value).type;
    }
    const constant = program.value(value);
    return is<CallableConstant>(constant) ? constant.type : null;
}

export class Dispatch {
    readonly nodes: Nodes;
    private readonly links: PairIndex;
    private readonly callables: PairIndex;
    private readonly indirect: Uint32Vector;

    constructor(program: Program, bodies: BodyList, selected: DemandIndex | null) {
        const nodes = new Nodes(program, bodies);
        let links = new PairIndex();
        let callables = new PairIndex();
        for (let i: uint32 = 0; i < program.values(); i += 1) {
            const id = new Id<Constant>(i);
            if (selected !== null && !selected.constant(id)) {
                continue;
            }
            const row = program.value(id);
            if (!is<CallableConstant>(row)) {
                continue;
            }
            const target = row.target;
            const source = is<Id<InstanceKey>>(target) ? bodies.instance(target) : nodes.external(target);
            links.insert(source, nodes.value(row.type), 0);
        }
        for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            if (selected !== null && !selected.delivery(id)) {
                continue;
            }
            const row = program.delivery(id);
            for (let slot: uint32 = 0; slot < row.functions.count; slot += 1) {
                const method = program.at(row.functions, slot);
                links.insert(bodies.instance(method), nodes.requirement(program.requirementAt(row.seen, slot)), 0);
            }
        }
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            if (selected !== null && !selected.body(i)) {
                continue;
            }
            const code = bodies.code(program, i);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const build = code.body.row(id).operation;
                if (is<ClosureBuild>(build)) {
                    links.insert(bodies.closure(build.body), nodes.value(code.body.slot(build.result).type), 0);
                } else if (
                    is<Widen>(build) &&
                    !build.from.same(build.to) &&
                    program.types.kind(build.from).same(kindCallable) &&
                    program.types.kind(build.to).same(kindCallable)
                ) {
                    callables.insert(build.from.position, build.to.position, 0);
                }
            }
        }
        let indirect = zeros(bodies.count);
        for (let i: uint32 = 0; i < links.count(); i += 1) {
            const source = links.leftAt(i);
            if (source < bodies.count) {
                indirect.replace(source, 1);
            }
        }
        this.indirect = move(indirect);
        this.nodes = nodes;
        this.links = move(links);
        this.callables = move(callables);
    }

    supplies(source: uint32, type: TypeId): boolean {
        return this.links.lookup(source, this.nodes.value(type)) !== null;
    }

    indirectCaller(body: uint32): boolean {
        return this.indirect.at(body) !== 0;
    }
    count(): uint32 {
        return this.links.count();
    }
    source(link: uint32): uint32 {
        return this.links.leftAt(link);
    }
    target(link: uint32): uint32 {
        return this.links.rightAt(link);
    }

    callableCount(): uint32 {
        return this.callables.count();
    }
    supplierType(pair: uint32): TypeId {
        return new Id<TypeRow>(this.callables.leftAt(pair));
    }
    seenType(pair: uint32): TypeId {
        return new Id<TypeRow>(this.callables.rightAt(pair));
    }
}
