import { Id } from "@base/identity/id";
import { localViews } from "./joined.js";
import type { Program } from "@program/rows/program";
import { Call, BuiltInTarget } from "@core/operations/call";
import { builtJoin, builtFind } from "@types/builtins/operations";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { usePut, type Verified } from "@core/bodies/verified";
import type { CallSignature } from "@core/storage/signature";
import { InputSlot, type Slot } from "@core/storage/slot";
import { FieldStep, TargetStep, type Place, type PlaceId } from "@core/storage/place";
import { lendsInput } from "../../layout/loan.js";
import type { Fillers } from "@core/bodies/fillers";
import { is, type borrow, move, type uint32 } from "@platform/core";

// Every appended value adds another receiver loan. Count the whole suffix.
export class Uses {
    private readonly fillers: borrow<Fillers, fillers>;

    private readonly views: Uint32Vector | null;

    offset(i: uint32): boolean {
        const views: borrow<Uint32Vector | null> = this.views;
        return views !== null && views.at(i) === 2;
    }

    inferred(i: uint32): boolean {
        const views: borrow<Uint32Vector | null> = this.views;
        return views !== null && views.at(i) !== 0;
    }

    constructor(code: Verified, program: Program, synchronous: boolean, fillers: Fillers) {
        let joins = false;
        let cuts = false;
        let counts = zeros(code.body.slotCount());
        this.fillers = fillers;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Call>(op)) {
                const target = op.target;
                if (is<BuiltInTarget>(target) && target.operation.same(builtJoin)) joins = true;
                if (is<BuiltInTarget>(target) && target.operation.same(builtFind) && op.inputs.count === 2) cuts = true;
            }
            const inputs = code.uses(id);
            for (let j: uint32 = 0; j < inputs.count; j += 1) {
                const use = code.use(code.at(inputs, j));
                if (use.action.same(usePut)) continue;
                const subject = use.subject;
                const root = is<Id<Place>>(subject) ? code.body.place(subject).root : null;
                const slot = is<Id<Slot>>(subject) ? subject : is<Id<Slot>>(root) ? root : null;
                if (slot === null) continue;
                const count = counts.at(slot.position);
                if (count < 0xffff_ffff) counts.replace(slot.position, count + 1);
            }
        }
        this.views = synchronous && (joins || cuts) ? localViews(program, code, counts, joins, cuts) : null;
    }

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
