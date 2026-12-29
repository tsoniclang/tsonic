import { IdList } from "../../base/identity/list.js";
import { type mut, type owned, move } from "../../platform/core.js";
import type { Block } from "../storage/block.js";
import { Body, BodyRows, type Result } from "./body.js";
import { LoopMark, ScopeMark, type LoopId, type ScopeId } from "../storage/marks.js";
import { type Operation, type OperationId, OperationRow } from "../operations/operation.js";
import type { Origin } from "../storage/origin.js";
import { Place, type PlaceId, type Step } from "../storage/place.js";
import { Run, type BodyPool } from "../storage/run.js";
import {
    CaptureSlot,
    constantSlot,
    InputSlot,
    localSlot,
    loopSlot,
    resultSlot,
    Slot,
    type SlotId,
    type SlotName,
    temporarySlot,
} from "../storage/slot.js";
import { ownedPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";

// Input order and block order are independent of when lowering needs a new slot.
export class Builder {
    rows: BodyRows;
    private inputs: IdList<Slot>;
    private captures: IdList<Slot>;
    readonly root: ScopeId;

    constructor() {
        let rows = new BodyRows();
        this.root = rows.scopes.add(new ScopeMark());
        this.rows = move(rows);
        this.inputs = new IdList<Slot>();
        this.captures = new IdList<Slot>();
    }

    scope(this: mut<Builder>): ScopeId {
        return this.rows.scopes.add(new ScopeMark());
    }
    loop(this: mut<Builder>): LoopId {
        return this.rows.loops.add(new LoopMark());
    }

    input(this: mut<Builder>, type: TypeId, content: PassingMode, name: SlotName): SlotId {
        const role = new InputSlot(this.inputs.count());
        const slot = new Slot(role, type, content, name, this.root);
        const id = this.rows.slots.add(slot);
        this.inputs.append(id);
        return id;
    }

    capture(this: mut<Builder>, type: TypeId, content: PassingMode, name: SlotName): SlotId {
        const role = new CaptureSlot(this.captures.count());
        const id = this.rows.slots.add(new Slot(role, type, content, name, this.root));
        this.captures.append(id);
        return id;
    }

    local(
        this: mut<Builder>,
        type: TypeId,
        content: PassingMode,
        name: SlotName | null,
        scope: ScopeId,
        mutable: boolean,
    ): SlotId {
        return this.rows.slots.add(new Slot(mutable ? localSlot : constantSlot, type, content, name, scope));
    }

    // For the value of the returns in one finalizer, or outside of all.
    result(this: mut<Builder>, type: TypeId, content: PassingMode): SlotId {
        return this.rows.slots.add(new Slot(resultSlot, type, content, null, this.root));
    }

    temporary(this: mut<Builder>, type: TypeId, scope: ScopeId): SlotId {
        return this.rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    }

    loan(this: mut<Builder>, type: TypeId, access: PassingMode, scope: ScopeId): SlotId {
        return this.rows.slots.add(new Slot(temporarySlot, type, access, null, scope));
    }

    kept(this: mut<Builder>, type: TypeId, content: PassingMode, scope: ScopeId): SlotId {
        return this.rows.slots.add(new Slot(loopSlot, type, content, null, scope));
    }

    place(this: mut<Builder>, slot: SlotId): PlaceId {
        const type: TypeId = this.rows.slots.at(slot).type;
        return this.rows.places.add(new Place(slot, new Run<Step, BodyPool>(0, 0), type));
    }

    append(this: mut<Builder>, block: mut<IdList<OperationRow>>, origin: Origin, operation: Operation): OperationId {
        const id = this.rows.operations.add(new OperationRow(origin, operation));
        block.append(id);
        return id;
    }

    finish(this: owned<Builder>, root: Block, result: Result | null): Body {
        const inputs = this.rows.pool.run(this.inputs);
        const captures = this.rows.pool.run(this.captures);
        const empty = new BodyRows();
        const rows = move(this.rows);
        this.rows = move(empty);
        return new Body(move(rows), inputs, captures, result, root);
    }
}
