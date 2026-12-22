import { legacyKind, legacyParameter, formMethod, formParameter } from "../syntax/legacy.js";
import { actConditionalLocalWrite, actConditionalParameterWrite, actLocalCopy, actLocalPlace, actLocalRead,
    actParameterCopy, actParameterPlace, actParameterRead, actReceiver, actReceiverCopy, actReplaceLocal,
    actReplaceParameter } from "../check/action-kinds.js";
import type { CaptureStore } from "./functions.js";
import type { BodyBuilder } from "../check/contexts.js";
import type { Action } from "../check/action-columns.js";
import type { Actions } from "../check/operations.js";
import { type CaptureId, type InstanceId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import type { EvaluationSite } from "../diagnostics/trail.js";
import { move, Error, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { AggregateTable, CallId, FailureId, Location, aggregate, direct, interfaceValue, isLocation, readDirect,
    storedLocation, takeStored, type Aggregate, type AggregateId, type FailureOrigin, type RuntimeValue, type Slot,
    type Stored } from "../types/value.js";

export class Calls {
    private rows: List<CallStorage> | null;
    private ordinal: uint32;
    private failures: List<FailureOrigin | null> | null;
    captures: CaptureStore | null;
    products: AggregateTable;

    constructor() {
        this.rows = null;
        this.ordinal = 0;
        this.failures = null;
        this.products = AggregateTable.working();
        this.captures = null;
    }

    retainFailure(this: mut<Calls>, origin: owned<FailureOrigin>): FailureId {
        if (this.failures === null) this.failures = createList<FailureOrigin | null>();
        const id = new FailureId(rowCount(this.failures));
        appendRow<FailureOrigin | null>(this.failures, move(origin));
        return id;
    }

    takeFailure(this: mut<Calls>, id: FailureId): FailureOrigin {
        if (this.failures === null) throw new Error("Missing failure storage");
        const origin = exchangeRow<FailureOrigin | null>(this.failures, id.index(), null);
        if (origin === null) throw new Error("Repeated failure publication");
        return move(origin);
    }

    enter(this: mut<Calls>): CallId {
        if (this.rows === null) this.rows = createList<CallStorage>();
        // Each call is covered by an admitted expression or release frame.
        if (this.ordinal === 0xffff_ffff) throw new Error("Unadmitted activation");
        const id = new CallId(rowCount(this.rows), this.ordinal);
        this.ordinal += 1;
        appendRow(this.rows, new CallStorage(id));
        return id;
    }

    at(id: owned<CallId>): borrow<CallStorage> {
        if (this.rows === null) throw new Error("Missing activation");
        const storage = rowAt(this.rows, id.index());
        if (!storage.id.same(id)) throw new Error("Expired activation");
        return storage;
    }

    edit(this: mut<Calls>, id: owned<CallId>): mut<CallStorage> {
        if (this.rows === null) throw new Error("Missing activation");
        let storage = editRow(this.rows, id.index());
        if (!storage.id.same(id)) throw new Error("Expired activation");
        return storage;
    }

    leave(this: mut<Calls>, id: CallId): void {
        if (this.rows === null || rowCount(this.rows) !== id.index() + 1) throw new Error("Out of order call exit");
        if (!rowAt(this.rows, id.index()).id.same(id)) throw new Error("Expired activation");
        popRow(this.rows);
    }

    readAt(constants: AggregateTable, address: Location): RuntimeValue | null {
        const position = address.position;
        if (address.call !== null) return readDirect(this.at(address.call).stored(position));
        if (address.view !== null) return interfaceValue(address.view);
        const owner = address.component;
        if (owner !== null) {
            const base: borrow<Aggregate> = owner.published ? constants.at(owner) : this.products.at(owner);
            return base.direct(position);
        }
        if (this.captures === null) throw new Error("Missing capture storage");
        return this.captures.read(position);
    }

    read(constants: AggregateTable, value: Stored): RuntimeValue | null {
        const address = storedLocation(value);
        return address === null ? readDirect(value) : this.readAt(constants, address);
    }

    take(this: mut<Calls>, address: Location): RuntimeValue | null {
        const position = address.position;
        if (address.call !== null) return this.edit(address.call).take(position);
        if (address.view !== null) throw new Error("Read-only interface view");
        if (address.component !== null) return this.products.edit(address.component).take(position);
        if (this.captures === null) throw new Error("Missing capture storage");
        return this.captures.take(position);
    }

    write(this: mut<Calls>, address: Location, value: owned<Stored>, retain: boolean): void {
        const position = address.position;
        if (address.call !== null) this.edit(address.call).write(position, value, retain);
        else if (address.view !== null) throw new Error("Read-only interface view");
        else if (address.component !== null) this.products.edit(address.component).write(position, value, retain);
        else {
            if (this.captures === null) throw new Error("Missing capture storage");
            this.captures.write(position, value, retain);
        }
    }

    private update(this: mut<Calls>, id: CallId, slot: uint32, value: owned<RuntimeValue>): void {
        const target = storedLocation(this.at(id).stored(slot));
        if (target === null) this.edit(id).write(slot, direct(value), false);
        else this.write(target, direct(value), false);
    }

    assign(this: mut<Calls>, id: CallId, node: NodeId, value: owned<RuntimeValue>): void {
        const slot = this.at(id).localSlot(node);
        this.update(id, slot, value);
    }

    replace(this: mut<Calls>, id: CallId, parameter: uint32, value: owned<RuntimeValue>): void {
        const slot = this.at(id).parameterSlot(parameter);
        this.update(id, slot, value);
    }

    prior(ops: Actions, constants: AggregateTable, id: CallId, action: Action): RuntimeValue | null {
        const storage = this.at(id);
        const position = storage.priorSlot(ops, action);
        return position === null ? null : this.read(constants, storage.stored(position));
    }

    receiver(constants: AggregateTable, id: CallId): AggregateId {
        const storage = this.at(id);
        const receiver = storage.hasReceiver() ? aggregate(this.read(constants, storage.stored(0))) : null;
        if (receiver === null) throw new Error("Missing instance receiver");
        return receiver;
    }

    parameter(constants: AggregateTable, id: CallId, slot: uint32): RuntimeValue {
        const storage = this.at(id);
        const value = this.read(constants, storage.stored(storage.parameterSlot(slot)));
        if (value === null) throw new Error("Uninitialized argument");
        return value;
    }

    local(constants: AggregateTable, id: CallId, node: NodeId): RuntimeValue {
        const storage = this.at(id);
        const value = this.read(constants, storage.stored(storage.localSlot(node)));
        if (value === null) throw new Error("Uninitialized local");
        return value;
    }
}

export class CallStorage {
    readonly id: CallId;
    specialization: InstanceId | null;
    captures: CaptureId | null;
    private slots: List<Stored>;
    private firstParameter: uint32;
    private locals: PairIndex | null;

    constructor(id: CallId) {
        this.id = id;
        this.specialization = null;
        this.captures = null;
        this.slots = createList<Stored>();
        this.firstParameter = 0;
        this.locals = null;
    }

    installReceiver(this: mut<CallStorage>, receiver: owned<Slot>): void {
        if (rowCount(this.slots) !== 0) throw new Error("Receiver follows arguments");
        appendRow<Stored>(this.slots, receiver);
        this.firstParameter = 1;
    }

    hasReceiver(): boolean { return this.firstParameter !== 0 && rowAt(this.slots, 0) !== null; }

    takeReceiver(this: mut<CallStorage>): AggregateId {
        if (this.firstParameter === 0) throw new Error("Missing instance receiver");
        const value = aggregate(this.take(0));
        if (value === null || value.array) throw new Error("Missing owned receiver");
        return value;
    }

    argument(this: mut<CallStorage>, value: owned<Slot>): void {
        appendRow<Stored>(this.slots, value);
    }

    bindArrow(this: mut<CallStorage>, syntax: Syntax, arrow: NodeId, count: uint32, site: EvaluationSite,
        reports: mut<Reports>): boolean {
        if (rowCount(this.slots) !== count) throw new Error("Crossed arrow arguments");
        if (count === 0) return true;
        this.locals = new PairIndex();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return false;
            this.locals.insert(legacyParameter(syntax, arrow, slot).position, 0, slot);
        }
        return true;
    }

    localSlot(node: NodeId): uint32 {
        const slot = this.locals === null ? null : this.locals.lookup(node.position, 0);
        if (slot === null) throw new Error("Missing local storage");
        return slot;
    }

    private direct(ops: Actions, action: Action): uint32 {
        if ((action.kind.same(actReceiver) || action.kind.same(actReceiverCopy)) && this.firstParameter !== 0) return 0;
        if (action.kind.same(actLocalRead) || action.kind.same(actLocalPlace) || action.kind.same(actLocalCopy)) return this.localSlot(ops.local.get(action).local);
        if (action.kind.same(actParameterRead) || action.kind.same(actParameterPlace) || action.kind.same(actParameterCopy)) return this.firstParameter + ops.parameter.get(action).parameter;
        throw new Error("Expected direct place");
    }

    consume(this: mut<CallStorage>, ops: Actions, action: Action): RuntimeValue | null {
        const slot = this.direct(ops, action);
        return this.take(slot);
    }

    take(this: mut<CallStorage>, slot: uint32): RuntimeValue | null {
        return takeStored(exchangeRow<Stored>(this.slots, slot, null));
    }

    address(ops: Actions, action: Action): Location {
        const slot = this.direct(ops, action);
        const value = rowAt(this.slots, slot);
        if (value === null) throw new Error("Borrow of uninitialized place");
        return storedLocation(value) ?? Location.activation(this.id, slot);
    }

    stored(slot: owned<uint32>): borrow<Stored> { return rowAt(this.slots, slot); }

    write(this: mut<CallStorage>, slot: uint32, value: owned<Stored>, retain: boolean): void {
        if (retain || isLocation(value)) throw new Error("Field initialization in activation");
        if (isLocation(this.stored(slot))) throw new Error("Indirect activation write");
        replaceRow(this.slots, slot, value);
    }

    parameterSlot(slot: uint32): uint32 { return this.firstParameter + slot; }

    bind(this: mut<CallStorage>, node: NodeId, value: owned<Stored>): void {
        if (this.locals === null) this.locals = new PairIndex();
        const previous = this.locals.insert(node.position, 0, rowCount(this.slots));
        if (previous === null) appendRow(this.slots, value);
        else replaceRow(this.slots, previous, value);
    }

    priorSlot(ops: Actions, action: Action): uint32 | null {
        if (action.kind.same(actReplaceLocal) || action.kind.same(actConditionalLocalWrite)) {
            return this.locals === null ? null : this.locals.lookup(ops.local.get(action).local.position, 0);
        }
        if (action.kind.same(actParameterPlace) || action.kind.same(actLocalPlace)) return this.direct(ops, action);
        if (action.kind.same(actReplaceParameter) || action.kind.same(actConditionalParameterWrite)) return this.parameterSlot(ops.parameter.get(action).parameter);
        throw new Error("Missing replaced owner");
    }

    withdraw(this: mut<CallStorage>, syntax: Syntax, builder: BodyBuilder, source: NodeId): RuntimeValue | null {
        const kind = legacyKind(syntax, source);
        let slot: uint32;
        if (kind.same(formMethod)) slot = 0;
        else if (kind.same(formParameter)) {
            const parameter = builder.formalSlot(source);
            if (parameter === null) throw new Error("Missing cleanup parameter");
            slot = this.firstParameter + parameter;
        } else {
            const index = this.locals === null ? null : this.locals.lookup(source.position, 0);
            if (index === null) return null;
            slot = index;
        }
        return this.take(slot);
    }
}
