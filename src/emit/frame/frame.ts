import { Id } from "@base/identity/id";
import type { SlotId } from "@core/storage/slot";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "../../tree/binding.js";

// The routine reserves one consecutive run of bindings in slot order.
export class Frame implements ImplicitlyCopyable {
    readonly first: uint32;

    constructor(first: uint32) { this.first = first; }

    name(slot: SlotId): Id<Binding> { return new Id<Binding>(this.first + slot.position); }
}
