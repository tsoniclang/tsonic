import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { BindingRef, type BodyStamp, ScopeRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { Error, move, type mut, type uint32 } from "../../../platform/core.js";
import { rowAt, rowCount } from "../../../platform/list.js";

// Bind the checked slots once. Some homes belong to the verifier and
// have no source declaration. Keep these after the source bindings.
export class Homes {
    readonly slots: Uint32Vector;
    readonly scopes: Uint32Vector;
    private counters: Uint32Vector;
    private readonly positions: Uint32Vector;

    constructor(code: Verified) {
        const tree = code.body.structure();
        const count = code.body.slotCount();
        let slots = new Uint32Vector(count);
        let positions = zeros(count);
        let scopes = zeros(code.body.scopeCount());
        for (let i: uint32 = 0; i < rowCount(tree.scopes); i += 1) {
            const scope = rowAt(tree.scopes, i);
            scopes.replace(scope.proof.position, i + 1);
        }
        for (let i: uint32 = 0; i < rowCount(tree.bindings); i += 1) {
            const local = rowAt(tree.bindings, i);
            const slot = local.slot.position;
            if (positions.at(slot) !== 0 || local.binding.position !== i) {
                throw new Error("Inconsistent binding index");
            }
            slots.append(slot);
            positions.replace(slot, i + 1);
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (positions.at(i) === 0) {
                slots.append(i);
                positions.replace(i, slots.count());
            }
        }
        this.counters = zeros(count);
        this.slots = move(slots);
        this.positions = move(positions);
        this.scopes = move(scopes);
    }

    binding(owner: BodyStamp, slot: SlotId): BindingRef {
        return new BindingRef(owner, this.positions.at(slot.position) - 1);
    }

    scope(owner: BodyStamp, slot: Slot): ScopeRef {
        const position = this.scopes.at(slot.scope.position);
        if (position === 0) {
            throw new Error("An observation has no enclosing scope");
        }
        return new ScopeRef(owner, position - 1);
    }

    retain(this: mut<Homes>, source: SlotId, position: SlotId): void {
        const binding = this.positions.at(source.position) - 1;
        this.counters.replace(binding, this.positions.at(position.position));
    }

    progress(source: BindingRef): BindingRef | null {
        const counter = this.counters.at(source.position);
        return counter === 0 ? null : new BindingRef(source.owner, counter - 1);
    }
}
