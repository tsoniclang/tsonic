import { design } from "../../../design.js";
import type { Verified } from "@core/bodies/verified";
import type { SlotId } from "@core/storage/slot";
import type { ObjectInputs } from "./forms.js";
import { type uint32 } from "@platform/core";
import { PlaceLoans } from "./place.js";
import type { Types } from "@types/formation/formation";
import { type Shapes } from "../model/shape.js";

export class Addresses {
    readonly names: PlaceLoans;

    constructor(types: Types, code: Verified, shapes: Shapes, inputs: ObjectInputs, body: uint32) {
        design();
    }

    boxed(slot: SlotId): boolean {
        design();
    }
}
