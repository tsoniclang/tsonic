import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { DeliveryKey, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Cleanup, Field } from "../../core/storage/layout.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, move, type mut, type uint32 } from "../../platform/core.js";
import { kindCallable } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { type BodyList, SlotSpace } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";

// One number for everything in a program that is lent or that holds a loan. A slot or a field that holds a value stands for
// the place itself, and one that holds a loan for that loan. A field has one number in all objects of its class.
export class LoanNodes {
    readonly slots: SlotSpace;
    // Everything that code outside of the program gets or gives.
    readonly outside: uint32;
    private readonly constants: uint32;
    private readonly fields: uint32;
    // By type one more than the first number, or zero.
    private functions: Uint32Vector;
    private views: Uint32Vector;
    private releases: Uint32Vector;
    private readonly firstCall: uint32;
    private members: PairIndex;
    private total: uint32;

    constructor(program: Program, bodies: BodyList) {
        const types = program.types.count();
        this.slots = new SlotSpace(program, bodies);
        this.outside = this.slots.count;
        this.constants = this.outside + 1;
        this.fields = this.constants + program.rows.moduleConstants.count();
        // Nonlocal storage is one contiguous range. Allocate a view once per
        // interface and use its first delivery for the signature widths.
        let next = this.fields + program.rows.fields.count();
        let views = zeros(types);
        let deliveries = new IdList<DeliveryKey>();
        for (let position: uint32 = 0; position < program.rows.deliveries.count(); position += 1) {
            const id = new Id<DeliveryKey>(position);
            const seen = program.rows.deliveries.at(id).seen.position;
            if (views.at(seen) === 0) {
                next += 1;
                views.replace(seen, next);
                deliveries.append(id);
            }
        }
        this.views = move(views);
        this.firstCall = next;
        this.total = next;
        this.functions = zeros(types);
        this.releases = zeros(types);
        this.members = new PairIndex();
        this.addTypes(program);
        this.addInterfaces(program, deliveries);
    }

    private reserve(this: mut<LoanNodes>, count: uint32): uint32 {
        const first = this.total;
        this.total += count;
        return first;
    }

    private addTypes(this: mut<LoanNodes>, program: Program): void {
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            const kind = program.types.kind(type);
            if (program.types.open(type)) {
                continue;
            }
            if (kind.same(kindCallable)) {
                const first = this.reserve(program.types.parameterCount(type) + 1);
                this.functions.replace(position, first + 1);
            }
        }
        for (let position: uint32 = 0; position < program.rows.cleanups.count(); position += 1) {
            const type = program.rows.cleanups.at(new Id<Cleanup>(position)).type;
            const release = this.reserve(1);
            this.releases.replace(type.position, release + 1);
        }
    }

    private addInterfaces(this: mut<LoanNodes>, program: Program, deliveries: IdList<DeliveryKey>): void {
        for (let position: uint32 = 0; position < deliveries.count(); position += 1) {
            const delivery = program.rows.deliveries.at(deliveries.at(position));
            const seen = delivery.seen.position;
            for (let member: uint32 = 0; member < delivery.functions.count; member += 1) {
                const width = inputCount(program, program.rows.pool.at(delivery.functions, member)) + 1;
                const first = this.reserve(width);
                this.members.insert(seen, member, first);
            }
        }
    }

    count(): uint32 {
        return this.total;
    }
    slot(body: uint32, slot: SlotId): uint32 {
        return this.slots.at(body, slot);
    }
    constant(id: ModuleConstantId): uint32 {
        return this.constants + id.position;
    }
    field(id: Id<Field>): uint32 {
        return this.fields + id.position;
    }

    // An input of a function type. Its result comes after the inputs.
    functionInput(type: TypeId, position: uint32): uint32 {
        return this.functions.at(type.position) - 1 + position;
    }
    functionResult(program: Program, type: TypeId): uint32 {
        return this.functionInput(type, program.types.parameterCount(type));
    }

    // The receiver is input zero. Without a delivery the caller can only reach an outside implementation.
    member(seen: TypeId, member: uint32, position: uint32): uint32 {
        if (this.views.at(seen.position) === 0) {
            return this.outside;
        }
        const first = this.members.lookup(seen.position, member);
        if (first === null) {
            throw new Error("Missing function of an interface");
        }
        return first + position;
    }

    // The object that a value of an interface shows, or the loan of it.
    view(seen: TypeId): uint32 | null {
        return known(this.views, seen);
    }
    retains(node: uint32): boolean {
        return node >= this.outside && node < this.firstCall;
    }
    // A value of the type while it is released.
    released(type: TypeId): uint32 | null {
        return known(this.releases, type);
    }
}

function known(rows: Uint32Vector, type: TypeId): uint32 | null {
    const first = rows.at(type.position);
    return first === 0 ? null : first - 1;
}

export function inputCount(program: Program, id: InstanceId): uint32 {
    return program.rows.instances.at(id).signature.inputs.count;
}
