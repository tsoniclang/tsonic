import type { Dispatch } from "@program/targets/selection/dispatch";
import { kindCallable, kindInterface } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { ExternalKey } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { CallSignature } from "@core/storage/signature";

export function dispatchKey(type: uint32, slot: uint32 | null): string {
    return slot === null ? `D${type}` : `I${type}_${slot}`;
}

export function descriptorConversion(program: Program, from: TypeId, to: TypeId): boolean {
    const kind = program.types.kind(from);
    return (kind.same(kindCallable) || kind.same(kindInterface)) && kind.same(program.types.kind(to));
}

export class Alternatives {
    readonly selected: borrow<Selection, selected>;
    functions: Map<uint32, Set<uint32>>;
    suppliers: Map<uint32, Set<uint32>>;
    deliveries: Map<uint32, Set<uint32>>;

    constructor(selected: Selection) {
        this.selected = selected;
        this.functions = new Map<uint32, Set<uint32>>();
        this.suppliers = new Map<uint32, Set<uint32>>();
        this.deliveries = new Map<uint32, Set<uint32>>();
        const dispatch: borrow<Dispatch> = selected.facts.dispatch;
        for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
            const link = dispatch.callable(i);
            if (link === null) {
                continue;
            }
            const type = link.type.position;
            const supplier = link.supplier;
            if (is<Id<ExternalKey>>(supplier)) {
                if (!this.suppliers.containsKey(type)) {
                    this.suppliers.set(type, new Set<uint32>());
                }
                this.suppliers[type].insert(supplier.position);
            } else {
                this.add(type, supplier);
            }
        }
        for (let i: uint32 = 0; i < dispatch.deliveryCount(); i += 1) {
            const seen = dispatch.deliveryType(i).position;
            if (!this.deliveries.containsKey(seen)) {
                this.deliveries.set(seen, new Set<uint32>());
            }
            this.deliveries[seen].insert(dispatch.deliveryId(i).position);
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
