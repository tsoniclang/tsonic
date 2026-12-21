import type { CaptureStore } from "./functions.js";
import type { BodyBuilder } from "../check/contexts.js";
import type { Action } from "../check/operations.js";
import type { CaptureId, InstanceId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { Error, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { aggregate, type Aggregate, Location, readStored, type RuntimeValue, type SlotOwner, type Stored,
    storedLocation, takeStored } from "../types/value.js";

export class CallId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
    index(): uint32 { return this.position; }
}

export class Calls {
    private rows: List<CallStorage> | null;

    captures: CaptureStore | null;

    constructor() {
        this.rows = null;
        this.captures = null;
    }

    enter(this: mut<Calls>): CallId {
        if (this.rows === null) this.rows = createList<CallStorage>();
        const id = new CallId(rowCount(this.rows));
        appendRow(this.rows, new CallStorage());
        return id;
    }

    at(id: owned<CallId>): borrow<CallStorage> {
        if (this.rows === null) throw new Error("Missing activation");
        return rowAt(this.rows, id.index());
    }

    edit(this: mut<Calls>, id: owned<CallId>): mut<CallStorage> {
        if (this.rows === null) throw new Error("Missing activation");
        return editRow(this.rows, id.index());
    }

    leave(this: mut<Calls>, id: CallId): void {
        if (this.rows === null || rowCount(this.rows) !== id.index() + 1) throw new Error("Out of order call exit");
        popRow(this.rows);
    }
}

export class CallStorage implements SlotOwner {
    specialization: InstanceId | null;
    captures: CaptureId | null;
    private slots: List<Stored>;
    private firstParameter: uint32;
    private locals: PairIndex | null;

    constructor() {
        this.specialization = null;
        this.captures = null;
        this.slots = createList<Stored>();
        this.firstParameter = 0;
        this.locals = null;
    }

    installReceiver(this: mut<CallStorage>, receiver: owned<Aggregate | Location>): void {
        if (rowCount(this.slots) !== 0) throw new Error("Receiver follows arguments");
        appendRow<Stored>(this.slots, receiver);
        this.firstParameter = 1;
    }

    hasReceiver(): boolean { return this.firstParameter !== 0 && rowAt(this.slots, 0) !== null; }

    takeReceiver(this: mut<CallStorage>): Aggregate {
        if (this.firstParameter === 0) throw new Error("Missing instance receiver");
        const value = this.take(0);
        if (value === null || value === true || value === false || value === "Absence" || value.kind !== "Nominal") {
            throw new Error("Missing owned receiver");
        }
        return value;
    }

    receiver(): Aggregate {
        const receiver = this.firstParameter === 0 ? null : aggregate(this.read(0));
        if (receiver === null) throw new Error("Missing instance receiver");
        return receiver;
    }

    argument(this: mut<CallStorage>, value: owned<RuntimeValue | Location>): void {
        appendRow<Stored>(this.slots, value);
    }

    bindArrow(this: mut<CallStorage>, syntax: Syntax, arrow: NodeId, count: uint32, site: EvaluationSite,
        reports: mut<Reports>): boolean {
        if (rowCount(this.slots) !== count) throw new Error("Crossed arrow arguments");
        if (count === 0) return true;
        this.locals = new PairIndex();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return false;
            this.locals.insert(syntax.parameter(arrow, slot).index(), 0, slot);
        }
        return true;
    }

    private localSlot(node: NodeId): uint32 {
        const slot = this.locals === null ? null : this.locals.lookup(node.index(), 0);
        if (slot === null) throw new Error("Missing local storage");
        return slot;
    }

    private direct(action: Action): uint32 {
        if ((action.kind === "Receiver" || action.kind === "ReceiverCopy") && this.firstParameter !== 0) return 0;
        if (action.kind === "LocalRead" || action.kind === "LocalPlace" || action.kind === "LocalCopy") return this.localSlot(action.local);
        if (action.kind === "ParameterRead" || action.kind === "ParameterPlace" || action.kind === "ParameterCopy") return this.firstParameter + action.parameter;
        throw new Error("Expected direct place");
    }

    consume(this: mut<CallStorage>, action: Action): RuntimeValue | null {
        const slot = this.direct(action);
        return this.take(slot);
    }

    take(this: mut<CallStorage>, slot: uint32): RuntimeValue | null {
        return takeStored(exchangeRow<Stored>(this.slots, slot, null));
    }

    address(action: Action): Location {
        const slot = this.direct(action);
        const value = rowAt(this.slots, slot);
        if (value === null) throw new Error("Borrow of uninitialized place");
        return storedLocation(value) ?? new Location(this, slot);
    }

    read(slot: uint32): RuntimeValue | null {
        return readStored(rowAt(this.slots, slot));
    }

    write(this: mut<CallStorage>, slot: uint32, value: owned<Stored>, retain: boolean): void {
        if (retain || storedLocation(value) !== null) throw new Error("Field initialization in activation");
        let target = storedLocation(editRow(this.slots, slot));
        if (target !== null) target.write(value, false);
        else replaceRow(this.slots, slot, value);
    }

    parameter(slot: uint32): RuntimeValue {
        const value = this.read(this.firstParameter + slot);
        if (value === null) throw new Error("Uninitialized argument");
        return value;
    }

    replace(this: mut<CallStorage>, slot: uint32, value: owned<RuntimeValue>): void {
        this.write(this.firstParameter + slot, value, false);
    }

    bind(this: mut<CallStorage>, node: NodeId, value: owned<Stored>): void {
        if (this.locals === null) this.locals = new PairIndex();
        const previous = this.locals.insert(node.index(), 0, rowCount(this.slots));
        if (previous === null) appendRow(this.slots, value);
        else replaceRow(this.slots, previous, value);
    }

    assign(this: mut<CallStorage>, node: NodeId, value: owned<RuntimeValue>): void {
        this.write(this.localSlot(node), value, false);
    }

    prior(action: Action): RuntimeValue | null {
        if (action.kind === "ReplaceLocal" || action.kind === "ConditionalLocalWrite") {
            const slot = this.locals === null ? null : this.locals.lookup(action.local.index(), 0);
            return slot === null ? null : this.read(slot);
        }
        if (action.kind === "ParameterPlace" || action.kind === "LocalPlace") return this.read(this.direct(action));
        if (action.kind === "ReplaceParameter" || action.kind === "ConditionalParameterWrite") {
            return this.read(this.firstParameter + action.parameter);
        }
        throw new Error("Missing replaced owner");
    }

    local(node: NodeId): RuntimeValue {
        const value = this.read(this.localSlot(node));
        if (value === null) throw new Error("Uninitialized local");
        return value;
    }

    withdraw(this: mut<CallStorage>, syntax: Syntax, builder: BodyBuilder, source: NodeId): RuntimeValue | null {
        const kind = syntax.kind(source);
        let slot: uint32;
        if (kind === "Method") slot = 0;
        else if (kind === "Parameter") {
            const parameter = builder.formalSlot(source);
            if (parameter === null) throw new Error("Missing cleanup parameter");
            slot = this.firstParameter + parameter;
        } else {
            const index = this.locals === null ? null : this.locals.lookup(source.index(), 0);
            if (index === null) return null;
            slot = index;
        }
        return this.take(slot);
    }
}
