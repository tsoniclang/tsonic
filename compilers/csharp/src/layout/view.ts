import type { Dispatch } from "@program/targets/selection/dispatch";
import type { Facts } from "@program/targets/selection/facts";
import { kindCallable, kindInterface } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { DeliveryKey, ExternalKey } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { CallSignature } from "@core/storage/signature";

export function descriptorConversion(program: Program, from: TypeId, to: TypeId): boolean {
    const kind = program.types.kind(from);
    return (kind.same(kindCallable) || kind.same(kindInterface)) && kind.same(program.types.kind(to));
}

export class Alternatives {
    readonly selected: borrow<Selection, selected>;
    consuming: Set<uint32>;
    functions: Map<uint32, Set<uint32>>;
    suppliers: Map<uint32, Set<uint32>>;
    deliveries: Map<uint32, Set<uint32>>;

    constructor(program: Program, selected: Selection) {
        this.selected = selected;
        this.consuming = new Set<uint32>();
        this.functions = new Map<uint32, Set<uint32>>();
        this.suppliers = new Map<uint32, Set<uint32>>();
        this.deliveries = new Map<uint32, Set<uint32>>();
        const facts: borrow<Facts> = selected.facts;
        const dispatch: borrow<Dispatch> = facts.dispatch;
        let types = new Map<uint32, uint32>();
        let externals = new Map<uint32, uint32>();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const id = new Id<TypeRow>(i);
            if (program.types.kind(id).same(kindCallable)) {
                types.set(dispatch.nodes.value(id), i);
            }
        }
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            externals.set(dispatch.nodes.external(new Id<ExternalKey>(i)), i);
        }
        for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
            const type = types.get(dispatch.target(i));
            if (type === null) {
                continue;
            }
            const supplier = dispatch.source(i);
            const external = externals.get(supplier);
            if (external !== null) {
                if (!this.suppliers.containsKey(type)) {
                    this.suppliers.set(type, new Set<uint32>());
                }
                this.suppliers[type].insert(external);
            } else if (supplier < facts.bodies.count) {
                this.add(type, supplier);
                if (program.callableOnce(new Id<TypeRow>(type))) {
                    this.consuming.insert(supplier);
                }
            }
        }
        for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            if (facts.index.delivery(id)) {
                const seen = program.delivery(id).seen.position;
                if (!this.deliveries.containsKey(seen)) {
                    this.deliveries.set(seen, new Set<uint32>());
                }
                this.deliveries[seen].insert(i);
            }
        }
    }

    add(this: mut<Alternatives>, type: uint32, id: uint32): void {
        if (!this.functions.containsKey(type)) {
            this.functions.set(type, new Set<uint32>());
        }
        this.functions[type].insert(id);
    }

    available(type: uint32): boolean {
        return this.deliveries.containsKey(type) || this.selected.facts.outside.gives(new Id<TypeRow>(type));
    }

    requirement(program: Program, type: uint32, position: uint32): CallSignature {
        return program.requirement(program.requirementAt(new Id<TypeRow>(type), position)).signature;
    }
}
