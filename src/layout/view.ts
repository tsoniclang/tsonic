import { Id } from "@base/identity/id";
import { CallableConstant, type Constant } from "@core/storage/constant";
import { BodyList } from "@program/rows/body-list";
import { ClosureBuild, InterfaceBuild } from "@core/operations/build";
import type { Verified } from "@core/bodies/verified";
import type { InstanceKey, DeliveryKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import type { CallSignature } from "@core/storage/signature";

// Identity numbers come directly from the shared body and delivery tables.
export class Alternatives {
    functions: Map<uint32, Set<uint32>>;
    suppliers: Map<uint32, Set<uint32>>;
    deliveries: Map<uint32, Set<uint32>>;

    constructor(program: Program, reach: Reach) {
        this.functions = new Map<uint32, Set<uint32>>();
        this.suppliers = new Map<uint32, Set<uint32>>();
        let native = new Set<uint32>();
        for (let n: uint32 = 0; n < reach.externals.count(); n += 1) native.add(reach.externals.at(n).position);
        this.deliveries = new Map<uint32, Set<uint32>>();
        for (let i: uint32 = 0; i < program.rows.constants.count(); i += 1) {
            const item = program.rows.constants.at(new Id<Constant>(i));
            if (!is<CallableConstant>(item)) continue;
            const target = item.target;
            if (is<Id<InstanceKey>>(target)) {
                if (reach.instances.at(target.position) !== 0) this.add(item.type.position, target.position);
            } else if (native.has(target.position)) {
                if (!this.suppliers.has(item.type.position)) this.suppliers.set(item.type.position, new Set<uint32>());
                this.suppliers[item.type.position].add(target.position);
            }
        }
        const bodies = new BodyList(program);
        for (let i: uint32 = 0; i < reach.bodies.count(); i += 1) {
            const code: borrow<Verified> = bodies.code(program, reach.bodies.at(i));
            for (let point = code.nextReached(0); point !== null; point = code.nextReached(point.position + 1)) {
                const row = code.body.rows.operations.at(point).operation;
                if (is<ClosureBuild>(row)) this.add(code.body.rows.slots.at(row.result).type.position, bodies.closure(row.body));
                if (!is<InterfaceBuild>(row)) continue;
                const seen = program.rows.deliveries.at(row.delivery).seen.position;
                if (!this.deliveries.has(seen)) this.deliveries.set(seen, new Set<uint32>());
                this.deliveries[seen].add(row.delivery.position);
            }
        }
    }

    private add(this: mut<Alternatives>, type: uint32, id: uint32): void {
        if (!this.functions.has(type)) this.functions.set(type, new Set<uint32>());
        this.functions[type].add(id);
    }

    requirement(program: Program, type: uint32, position: uint32): CallSignature | null {
        if (!this.deliveries.has(type)) return null;
        for (const id of this.deliveries[type]) {
            const row = program.rows.deliveries.at(new Id<DeliveryKey>(id));
            const key = program.rows.pool.at(row.functions, position);
            return program.rows.instances.at(key).signature;
        }
        return null;
    }
}
