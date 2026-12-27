import { Id } from "@base/identity/id";
import type { Program } from "@program/rows/program";
import { type Verified } from "@core/bodies/verified";
import type { CallSignature } from "@core/storage/signature";
import { InputSlot, type Slot } from "@core/storage/slot";
import { FieldStep, TargetStep, type PlaceId } from "@core/storage/place";
import { lendsInput } from "../../layout/loan.js";
import type { Fillers } from "@core/bodies/fillers";
import { is, type borrow, type uint32 } from "@platform/core";

export class Uses {
    private readonly fillers: borrow<Fillers, fillers>;

    constructor(fillers: Fillers) { this.fillers = fillers; }

    loan(position: uint32): PlaceId | null {
        const slot = new Id<Slot>(position);
        const loan = this.fillers.loan(slot);
        if (loan === null) return null;
        return loan.place;
    }

    // A shared input reference outlives the whole body. Only plain fields
    // preserve this origin without going through another address.
    reference(program: Program, code: Verified, signature: CallSignature, position: uint32): boolean {
        const id = this.loan(position);
        if (id === null) return false;
        const path = code.body.place(id);
        const root = path.root;
        if (!is<Id<Slot>>(root) || path.steps.count === 0) return false;
        const input = code.body.slot(root);
        const role = input.role;
        if (!is<InputSlot>(role) || !input.content.read() || !this.fillers.original(root) || lendsInput(program, signature, role.position)) return false;
        for (let i: uint32 = 0; i < path.steps.count; i += 1) {
            const step = code.body.step(code.body.at(path.steps, i));
            if (i === 0 ? !is<TargetStep>(step) : !is<FieldStep>(step)) return false;
        }
        return true;
    }
}
