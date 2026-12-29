import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Borrow } from "@core/operations/transfer";
import type { SlotId } from "@core/storage/slot";
import type { ObjectInputs } from "./forms.js";
import { is, type uint32 } from "@platform/core";
import { PlaceLoans } from "./place.js";
import { slotRoot, storageDepth } from "../model/place.js";
import type { Types } from "@types/formation/formation";
import { replaceable, type Shapes } from "../model/shape.js";

// A reached address of a whole variable needs a cell. Fields and elements already have a base.
export class Addresses {
    readonly names: PlaceLoans;
    private cells: Uint32Vector;

    constructor(types: Types, code: Verified, shapes: Shapes, inputs: ObjectInputs, body: uint32) {
        this.names = new PlaceLoans(code);
        this.cells = zeros(code.body.slotCount());
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (
                !is<Borrow>(operation) ||
                !replaceable(types, code.body.slot(operation.result).type, operation.access.local()) ||
                this.names.at(operation.result) !== null
            ) {
                continue;
            }
            if (inputs.direct(body, operation.result)) {
                continue;
            }
            const place = code.body.place(operation.place);
            const root = slotRoot(place);
            if (storageDepth(code.body, shapes, place, code.body.slot(root).type) === 0) {
                this.cells.replace(root.position, 1);
            }
        }
    }

    boxed(slot: SlotId): boolean {
        return this.cells.at(slot.position) !== 0;
    }
}
