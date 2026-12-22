import { actArrowParameter, actArrowParameterName, actAwait, actConditionalParameterWrite, actConstantRead,
    actFieldCopy, actFieldRead, actIndexCopy, actIndexRead, actInitializeParameter, actLocalCopy, actLocalRead,
    actParameterCopy, actParameterPlace, actParameterRead, actPayloadCopy, actPayloadRead, actReceiver,
    actReceiverCopy, actReplaceParameter, actYield } from "./action-kinds.js";
import type { HeaderUse } from "./header-uses.js";
import { Continuations } from "./continuations.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import { Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { PairIndex } from "../base/pair-index.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { Action } from "./action-columns.js";
import { Actions } from "./operations.js";
import { evaluation } from "./call-actions.js";

function copiedInput(ops: mut<Actions>, read: Action): Action {
    if (read.kind.same(actConstantRead)) {
        ops.constantRead.edit(read).owned = true;
        return read;
    }
    if (read.kind.same(actLocalRead)) return new Action(actLocalCopy, read.type, read.position);
    if (read.kind.same(actPayloadRead)) return new Action(actPayloadCopy, read.type, read.position);
    if (read.kind.same(actIndexRead)) return new Action(actIndexCopy, read.type, read.position);
    if (read.kind.same(actFieldRead)) return new Action(actFieldCopy, read.type, read.position);
    if (read.kind.same(actParameterRead)) return new Action(actParameterCopy, read.type, read.position);
    if (read.kind.same(actReceiver)) return evaluation(actReceiverCopy, read.type);
    throw new Error("Expected a place read");
}

export class Sites {
    private headers: List<HeaderUse | null>;
    private details: Uint32Vector;
    private actions: List<Action>;
    private payloads: PairIndex | null;

    constructor(nodes: uint32) {
        this.headers = createList<HeaderUse | null>();
        this.actions = createList<Action>();
        this.payloads = null;
        this.details = new Uint32Vector(nodes);
    }

    add(this: mut<Sites>, header: HeaderUse | null, slot: uint32 | null): void {
        appendRow(this.headers, header);
        this.details.append(slot === null ? 0 : slot + 1);
    }

    discard(this: mut<Sites>, index: uint32): void {
        if (this.details.at(index) !== rowCount(this.actions)) throw new Error("Crossed body decision");
        this.details.replace(index, 0);
        popRow(this.actions);
    }

    decide(this: mut<Sites>, node: NodeId, action: owned<Action>): void {
        const index = node.position;
        if (rowAt(this.headers, index) !== null || this.details.at(index) !== 0) throw new Error("Unexpected body decision");
        appendRow(this.actions, action);
        this.details.replace(index, rowCount(this.actions));
    }

    action(node: owned<NodeId>): Action | null {
        const index = node.position;
        if (rowAt(this.headers, index) !== null) return null;
        const slot = this.details.at(index);
        return slot === 0 ? null : rowAt(this.actions, slot - 1);
    }

    private position(node: NodeId): uint32 {
        const slot = this.details.at(node.position);
        if (slot === 0 || rowAt(this.headers, node.position) !== null) throw new Error("Missing body decision");
        return slot - 1;
    }

    decision(node: owned<NodeId>): Action { return rowAt(this.actions, this.position(node)); }

    publish(ops: mut<Actions>, continuations: mut<Continuations>): void {
        const count = continuations.mark();
        if (count === 0) return;
        let seen = new PairIndex();
        for (let index: uint32 = 0; index < count; index += 1) {
            const item = continuations.at(index);
            if (seen.insert(item.cut.position, item.source.position, 0) !== null) continue;
            let operation = this.decision(item.cut);
            if (!operation.kind.same(actAwait) && !operation.kind.same(actYield)) throw new Error("Missing suspension");
            ops.suspension.edit(operation).keep(item);
        }
        continuations.rewind(0);
    }

    settleIndex(ops: mut<Actions>, node: NodeId, index: uint32): void {
        let action = this.decision(node);
        if ((!action.kind.same(actIndexRead) && !action.kind.same(actIndexCopy)) || ops.index.get(action).place !== null || !ops.index.get(action).dynamic()) {
            throw new Error("Invalid module index settlement");
        }
        ops.index.edit(action).index = index;
    }

    actionType(node: NodeId): TypeId | null {
        const action = this.action(node);
        return action === null ? null : action.type;
    }

    parameterAt(ops: Actions, node: NodeId): uint32 | null {
        if (rowAt(this.headers, node.position) === null) {
            const action = this.action(node);
            if (action === null || (!action.kind.same(actArrowParameter) && !action.kind.same(actArrowParameterName)
                && !action.kind.same(actParameterRead) && !action.kind.same(actParameterCopy)
                && !action.kind.same(actParameterPlace) && !action.kind.same(actInitializeParameter)
                && !action.kind.same(actConditionalParameterWrite) && !action.kind.same(actReplaceParameter))) return null;
            return ops.parameterOf(action);
        }
        const slot = this.details.at(node.position);
        return slot === 0 ? null : slot - 1;
    }

    copyInput(this: mut<Sites>, ops: mut<Actions>, node: NodeId): void {
        const slot = this.position(node);
        const replacement = copiedInput(ops, rowAt(this.actions, slot));
        replaceRow<Action>(this.actions, slot, replacement);
    }

    takePayload(this: mut<Sites>, argument: NodeId): void {
        if (this.payloads === null) this.payloads = new PairIndex();
        if (this.payloads.insert(argument.position, 0, 0) !== null) throw new Error("Repeated payload grant");
    }

    takesPayload(argument: NodeId): boolean {
        return this.payloads !== null && this.payloads.lookup(argument.position, 0) !== null;
    }

    header(node: NodeId): HeaderUse | null { return rowAt(this.headers, node.position); }
}
