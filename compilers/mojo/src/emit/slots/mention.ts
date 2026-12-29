import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { Slot, SlotId } from "@core/storage/slot";
import type { mut, uint32 } from "@platform/core";
import { Location } from "./level.js";

// The places in the output where each slot is used.
export class Mentions {
    private slots: IdList<Slot>;
    private blocks: Uint32Vector;
    private positions: Uint32Vector;
    // One for a use after the point of the operation: of what it gives, and of what its ways out release.
    private sides: Uint32Vector;

    constructor() {
        this.slots = new IdList<Slot>();
        this.blocks = new Uint32Vector(0xffff_ffff);
        this.positions = new Uint32Vector(0xffff_ffff);
        this.sides = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Mentions>, slot: SlotId, spot: Location, behind: boolean): void {
        this.slots.append(slot);
        this.blocks.append(spot.block);
        this.positions.append(spot.position);
        this.sides.append(behind ? 1 : 0);
    }

    count(): uint32 {
        return this.slots.count();
    }
    slot(position: uint32): Id<Slot> {
        return this.slots.at(position);
    }
    spot(position: uint32): Location {
        return new Location(this.blocks.at(position), this.positions.at(position));
    }
    behind(position: uint32): boolean {
        return this.sides.at(position) !== 0;
    }
}
