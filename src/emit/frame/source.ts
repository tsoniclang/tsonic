import { Id } from "@base/identity/id";
import type { OperationRow } from "@core/operations/operation";
import { localViews } from "./joined.js";
import type { Program } from "@program/rows/program";
import { Call, BuiltInTarget } from "@core/operations/call";
import { builtJoin, builtFind } from "@types/builtins/operations";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { ElementUses } from "@core/bodies/element-uses";
import { usePut, type Verified } from "@core/bodies/verified";
import { lending } from "../slots/lending.js";
import type { CallSignature } from "@core/storage/signature";
import { InputSlot, type Slot } from "@core/storage/slot";
import { FieldStep, TargetStep, type Place, type PlaceId } from "@core/storage/place";
import { lendsInput } from "../../layout/loan.js";
import type { Fillers } from "@core/bodies/fillers";
import { Copy } from "@core/operations/transfer";
import { is, type borrow, move, type uint32 } from "@platform/core";

// Every appended value adds another receiver loan. Count the whole suffix.
export class Uses {
    readonly elements: ElementUses;
    private readonly fillers: borrow<Fillers, fillers>;
    private readonly counts: Uint32Vector;
    private readonly calls: Uint32Vector;
    private readonly pairs: Uint32Vector | null;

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
        this.elements = new ElementUses(code);
        let joins = false;
        let cuts = false;
        let copy = false;
        let counts = zeros(code.body.slotCount());
        let calls = zeros(counts.count());
        this.fillers = fillers;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Copy>(op) && code.facts.spare.at(id)) copy = true;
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
                if (is<Call>(op)) calls.replace(slot.position, id.position + 1);
                const count = counts.at(slot.position);
                if (count < 0xffff_ffff) counts.replace(slot.position, count + 1);
            }
        }
        this.views = synchronous && (joins || cuts) ? localViews(program, code, counts, joins, cuts) : null;
        this.counts = move(counts);
        this.calls = move(calls);
        this.pairs = copy ? lending(program, code, fillers) : null;
    }

    loan(code: Verified, position: uint32): PlaceId | null {
        const slot = new Id<Slot>(position);
        const loan = this.fillers.loan(slot);
        if (loan === null) return null;
        const by = this.fillers.source(slot);
        const pair: uint32 = by === null ? 0 : this.pair(by.position);
        if (pair === 0) return loan.place;
        // The spare operation forms its loan directly from the copied place.
        const original = code.body.row(new Id<OperationRow>(pair - 1)).operation;
        return is<Copy>(original) ? original.place : null;
    }

    // A shared input reference outlives the whole body. Only plain fields
    // preserve this origin without going through another address.
    reference(program: Program, code: Verified, signature: CallSignature, position: uint32): boolean {
        const id = this.loan(code, position);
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

    consumer(code: Verified, position: uint32): Call | null {
        const at = this.calls.at(position);
        if (at === 0 || this.counts.at(position) !== 1) return null;
        const op = code.body.row(new Id<OperationRow>(at - 1)).operation;
        return is<Call>(op) ? op : null;
    }

    pair(position: uint32): uint32 {
        const pairs: borrow<Uint32Vector | null> = this.pairs;
        return pairs === null ? 0 : pairs.at(position);
    }
    at(position: uint32): uint32 { return this.counts.at(position); }
}
