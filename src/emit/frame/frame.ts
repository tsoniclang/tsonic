import type { BodyForm } from "@core/bodies/function";
import type { Uses } from "./source.js";
import type { ConstructionPlan } from "../../selection/constructors.js";
import type { Verified } from "@core/bodies/verified";
import { Id } from "@base/identity/id";
import { type Slot, isResult, type SlotId } from "@core/storage/slot";
import type { Layout } from "../../layout/layout.js";
import type { borrow, ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "../../tree/binding.js";

// The routine reserves one consecutive run of bindings in slot order.
export class Frame implements ImplicitlyCopyable {
    readonly uses: borrow<Uses, uses>;
    readonly layout: borrow<Layout, layout>;
    readonly test: boolean;
    readonly waits: boolean;
    readonly yields: boolean;
    readonly first: uint32;

    readonly fields: uint32;
    readonly assembled: boolean;
    readonly object: SlotId | null;

    constructor(first: uint32, plan: ConstructionPlan, form: BodyForm, layout: Layout, uses: Uses) {
        this.layout = layout;
        this.test = layout.test;
        this.uses = uses;
        this.yields = form.yields;
        this.waits = form.waits;
        this.first = first;
        this.object = plan.object;
        this.fields = plan.fields;
        this.assembled = plan.assembled;
    }

    field(position: uint32): Id<Binding> { return new Id<Binding>(this.first - this.fields + position); }

    building(slot: SlotId): boolean {
        const object = this.object;
        return object !== null && object.same(slot);
    }

    // A finalizer can replace an ordinary result without a language
    // release. Keep Rust ownership until the selected return takes it.
    pending(code: Verified, slot: SlotId): boolean {
        if (code.facts.continuations.count() === 0 || this.building(slot)) return false;
        const row: borrow<Slot> = code.body.rows.slots.at(slot);
        return isResult(row) && !this.layout.releasing.has(row.type);
    }

    name(slot: SlotId): Id<Binding> { return new Id<Binding>(this.first + slot.position); }
}
