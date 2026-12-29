import type { StorageUses } from "@program/targets/selection/storage";
import type { Body } from "@core/bodies/body";
import type { Id } from "@base/identity/id";
import type { Shapes } from "../../layout/size.js";
import { kindList } from "@types/domains/domains";
import { scalarInput } from "../../layout/loan.js";
import type { ResultBinding } from "@types/rows/origins";
import { InputSlot, isResult, type Slot } from "@core/storage/slot";
import { rootScope } from "@core/storage/marks";
import type { PassingMode } from "@types/rows/type-rows";
import { Variable } from "../../tree/routine.js";
import { Type } from "../../tree/type.js";

export function mode(content: PassingMode, interior: boolean): string {
    if (content.owned()) {
        return "";
    }
    return content.mutable() || interior ? "ref " : "in ";
}

export function variable(slot: Slot, type: Type, origins: ResultBinding, receiver: boolean): Variable {
    const scope = isResult(slot) ? rootScope() : slot.scope;
    const role = slot.role;
    const bits = is<InputSlot>(role) ? scalarInput(type, origins, receiver, role.position) : type.scalar;
    return parameter(type, slot.content, scope.position, bits);
}

export function parameter(type: Type, access: PassingMode, scope: uint32, bits: boolean): Variable {
    if (type.union && access.read()) {
        return new Variable(new Type("global::Tsonic.Runtime.UnionLoan"), "", scope);
    }
    let slot = type;
    slot.writableView = type.view && access.mutable();
    slot.borrowed = access.read() && type.keyword === "global::Tsonic.Runtime.Binding";
    const value = type.view || slot.borrowed || (access.read() && bits);
    return new Variable(slot, value ? "" : mode(access, slot.interior), scope);
}

// The shared storage group has already joined the list owners and
// propagated all needs of their views. CLR List cannot lend its buffer.
export class ListInputs {
    readonly method: uint32;
    readonly reads: Set<uint32>;

    constructor(shapes: Shapes, method: uint32, body: Body) {
        this.method = method;
        let reads = new Set<uint32>();
        for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
            const id = body.at<Slot>(body.inputs, i);
            const slot = body.slot(id);
            if (slot.content.read() && shapes.program.types.kind(slot.type).same(kindList)) {
                reads.insert(shapes.table.uses.group(shapes.selected.loans.nodes.slot(method, id)));
            }
        }
        this.reads = move(reads);
    }

    select(shapes: Shapes, id: Id<Slot>, slot: Slot, type: Type): Type {
        if (!type.block || !shapes.program.types.kind(slot.type).same(kindList)) {
            return type;
        }
        const uses: borrow<StorageUses> = shapes.table.uses;
        const group = uses.group(shapes.selected.loans.nodes.slot(this.method, id));
        const needs = uses.needs(group);
        if (needs === null) {
            return type;
        }
        const part = shapes.program.types.argument(slot.type, 0);
        if (type.ownsElements() || shapes.selected.hasDuty(part) || shapes.table.platformEnd.at(part.position) !== 0) {
            return type;
        }
        const grows = needs.lengthChange || needs.capacity;
        if (grows && (needs.readProjection || needs.changeProjection)) {
            return type;
        }
        const item = type.viewItem;
        const read = this.reads.contains(group);
        // The final body, including its frame and callers, decides whether
        // the slice can become a call-bounded span in ordinary().
        const name = grows ? `global::System.Collections.Generic.List<${item}>` : `${item}[]`;
        let result = new Type(read ? `Slice<${item}>` : name);
        result.listForm = read ? "slice" : grows ? "list" : "array";
        result.viewItem = item;
        result.view = read && is<InputSlot>(slot.role);
        result.block = !read;
        result.include(type);
        return result;
    }
}
