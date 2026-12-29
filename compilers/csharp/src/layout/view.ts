import { rowAt, rowCount } from "@platform/list";
import type { Operation } from "@core/operations/operation";
import { kindCallable, kindInterface } from "@types/domains/domains";
import type { TypeRow, TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import { CallableConstant, type Constant } from "@core/storage/constant";
import type { BodyList } from "@program/rows/body-list";
import { ClosureBuild, InterfaceBuild, Widen } from "@core/operations/build";
import type { Verified } from "@core/bodies/verified";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Suppliers } from "@program/targets/suppliers";
import type { Selection } from "@program/targets/selection/selection";
import type { Outside } from "@program/types/outside";
import type { CallSignature } from "@core/storage/signature";

// LLD 4, consuming calls and thread guarantees. A change of invocation
// rights or thread guarantees preserves one descriptor.
export function descriptorConversion(program: Program, from: TypeId, to: TypeId): boolean {
    const kind = program.types.kind(from);
    return (kind.same(kindCallable) || kind.same(kindInterface)) && kind.same(program.types.kind(to));
}

function forward(table: mut<Map<uint32, Set<uint32>>>, from: uint32, to: uint32): boolean {
    if (!table.containsKey(from)) {
        return false;
    }
    let missing: uint32[] = [];
    for (const id of table[from]) {
        if (!table.containsKey(to) || !table[to].contains(id)) {
            missing.push(id);
        }
    }
    if (missing.len() === 0) {
        return false;
    }
    if (!table.containsKey(to)) {
        table.set(to, new Set<uint32>());
    }
    for (const id of missing) {
        table[to].insert(id);
    }
    return true;
}

function propagate(table: mut<Map<uint32, Set<uint32>>>, edges: Widen[]): void {
    let changed = true;
    while (changed) {
        changed = false;
        for (const edge of edges) {
            if (forward(table, edge.from.position, edge.to.position)) {
                changed = true;
            }
        }
    }
}

// Identity numbers come directly from the shared body and delivery tables.
export class Alternatives {
    readonly outside: borrow<Outside, selected>;
    readonly bodies: borrow<BodyList, selected>;
    stack: Set<uint32>;
    jobs: Suppliers | null;
    consuming: Set<uint32>;
    functions: Map<uint32, Set<uint32>>;
    suppliers: Map<uint32, Set<uint32>>;
    deliveries: Map<uint32, Set<uint32>>;

    constructor(program: Program, selected: Selection) {
        this.stack = new Set<uint32>();
        this.jobs = null;
        this.consuming = new Set<uint32>();
        this.functions = new Map<uint32, Set<uint32>>();
        this.suppliers = new Map<uint32, Set<uint32>>();
        this.bodies = selected.bodies;
        this.outside = selected.outside;
        this.deliveries = new Map<uint32, Set<uint32>>();
        let edges: Widen[] = [];
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const need = rowAt(selected.demand, i);
            const id = need.subject;
            if (is<Id<Constant>>(id)) {
                const item = program.value(id);
                if (!is<CallableConstant>(item)) {
                    continue;
                }
                const target = item.target;
                if (is<Id<InstanceKey>>(target)) {
                    this.add(item.type.position, target.position);
                } else {
                    if (!this.suppliers.containsKey(item.type.position)) {
                        this.suppliers.set(item.type.position, new Set<uint32>());
                    }
                    this.suppliers[item.type.position].insert(target.position);
                }
                continue;
            }
            if (need.reason !== "Code") {
                continue;
            }
            if (!is<Id<InstanceKey>>(id) && !is<Id<ClosureKey>>(id)) {
                throw new Error("Code needs a body");
            }
            const method = is<Id<InstanceKey>>(id) ? this.bodies.instance(id) : this.bodies.closure(id);
            const code: borrow<Verified> = this.bodies.code(program, method);
            for (let point = code.nextReached(0); point !== null; point = code.nextReached(point.position + 1)) {
                const row: Operation = code.body.row(point).operation;
                if (is<Widen>(row) && !row.from.same(row.to) && descriptorConversion(program, row.from, row.to)) {
                    edges.push(row);
                }
                if (is<ClosureBuild>(row)) {
                    const type = code.body.slot(row.result).type;
                    const arrow = this.bodies.closure(row.body);
                    this.add(type.position, arrow);
                    if (program.callableOnce(program.closure(row.body).type)) {
                        this.consuming.insert(arrow);
                    }
                }
                if (!is<InterfaceBuild>(row)) {
                    continue;
                }
                const seen = program.delivery(row.delivery).seen.position;
                if (!this.deliveries.containsKey(seen)) {
                    this.deliveries.set(seen, new Set<uint32>());
                }
                this.deliveries[seen].insert(row.delivery.position);
            }
        }
        propagate(this.functions, edges);
        propagate(this.suppliers, edges);
        propagate(this.deliveries, edges);
    }

    add(this: mut<Alternatives>, type: uint32, id: uint32): void {
        if (!this.functions.containsKey(type)) {
            this.functions.set(type, new Set<uint32>());
        }
        this.functions[type].insert(id);
    }

    available(type: uint32): boolean {
        return this.deliveries.containsKey(type) || this.outside.gives(new Id<TypeRow>(type));
    }

    requirement(program: Program, type: uint32, position: uint32): CallSignature {
        const key = program.requirementAt(new Id<TypeRow>(type), position);
        return program.requirement(key).signature;
    }
}
