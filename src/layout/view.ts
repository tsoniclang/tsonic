import { rowAt, rowCount } from "@platform/list";
import type { Operation } from "@core/operations/operation";
import type { TypeRow } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import { CallableConstant, type Constant } from "@core/storage/constant";
import type { BodyList } from "@program/rows/body-list";
import { ClosureBuild, InterfaceBuild } from "@core/operations/build";
import type { Verified } from "@core/bodies/verified";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { Outside } from "@program/types/outside";
import type { CallSignature } from "@core/storage/signature";

// Identity numbers come directly from the shared body and delivery tables.
export class Alternatives {
    readonly outside: borrow<Outside, selected>;
    readonly bodies: borrow<BodyList, selected>;
    stack: Set<uint32>;
    consuming: Set<uint32>;
    functions: Map<uint32, Set<uint32>>;
    suppliers: Map<uint32, Set<uint32>>;
    deliveries: Map<uint32, Set<uint32>>;

    constructor(program: Program, selected: Selection) {
        this.stack = new Set<uint32>();
        this.consuming = new Set<uint32>();
        this.functions = new Map<uint32, Set<uint32>>();
        this.suppliers = new Map<uint32, Set<uint32>>();
        this.bodies = selected.bodies;
        this.outside = selected.outside;
        this.deliveries = new Map<uint32, Set<uint32>>();
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const need = rowAt(selected.demand, i);
            const id = need.subject;
            if (is<Id<Constant>>(id)) {
                const item = program.value(id);
                if (!is<CallableConstant>(item)) continue;
                const target = item.target;
                if (is<Id<InstanceKey>>(target)) this.add(item.type.position, target.position);
                else {
                    if (!this.suppliers.has(item.type.position)) this.suppliers.set(item.type.position, new Set<uint32>());
                    this.suppliers[item.type.position].add(target.position);
                }
                continue;
            }
            if (need.reason !== "Code") continue;
            if (!is<Id<InstanceKey>>(id) && !is<Id<ClosureKey>>(id)) throw new Error("Code needs a body");
            const method = is<Id<InstanceKey>>(id) ? this.bodies.instance(id) : this.bodies.closure(id);
            const code: borrow<Verified> = this.bodies.code(program, method);
            for (let point = code.nextReached(0); point !== null; point = code.nextReached(point.position + 1)) {
                const row: Operation = code.body.row(point).operation;
                if (is<ClosureBuild>(row)) {
                    const type = code.body.slot(row.result).type;
                    const arrow = this.bodies.closure(row.body);
                    this.add(type.position, arrow);
                    if (program.callableOnce(type)) this.consuming.add(arrow);
                }
                if (!is<InterfaceBuild>(row)) continue;
                const seen = program.delivery(row.delivery).seen.position;
                if (!this.deliveries.has(seen)) this.deliveries.set(seen, new Set<uint32>());
                this.deliveries[seen].add(row.delivery.position);
            }
        }
    }

    private add(this: mut<Alternatives>, type: uint32, id: uint32): void {
        if (!this.functions.has(type)) this.functions.set(type, new Set<uint32>());
        this.functions[type].add(id);
    }

    available(type: uint32): boolean {
        return this.deliveries.has(type) || this.outside.gives(new Id<TypeRow>(type));
    }

    requirement(program: Program, type: uint32, position: uint32): CallSignature {
        const key = program.requirementAt(new Id<TypeRow>(type), position);
        return program.requirement(key).signature;
    }
}
