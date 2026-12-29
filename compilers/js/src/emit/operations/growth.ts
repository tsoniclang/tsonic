import { Id } from "@base/identity/id";
import { ArrayBuild } from "@core/operations/build";
import { wholeSlot } from "@core/bodies/fillers";
import type { Slot, SlotId } from "@core/storage/slot";
import { MachineTarget, SliceAction, slicePart, ListAction, listAppend } from "@core/operations/machine";
import { same } from "../adapters/helper.js";
import { directNext } from "../frame/next.js";
import type { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Arm, type Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { Borrow, Write } from "@core/operations/transfer";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { takenType } from "../../layout/model/place.js";
import { ListShape } from "../../layout/model/shape.js";
import { runtimeAppendAll, runtimeAppendBytes } from "../../runtime/catalog.js";
import type { Block } from "../../tree/block.js";
import type { Expression } from "../../tree/expression.js";
import { operatorEqual } from "../../tree/operator.js";
import { Evaluate, If, type Statement } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, member, nothing } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { assign, variable } from "../slots/result.js";
import { incoming, placeValue } from "../values/place.js";
import { Whole } from "../values/slice.js";

// Only a choice needs to remember the selected arm at Install.
// Zero means ordinary replacement. One and two select arrays and bytes.
class Change implements ImplicitlyCopyable {
    readonly items: TypeId | null;
    readonly bytes: TypeId | null;

    constructor(items: TypeId | null, bytes: TypeId | null) {
        this.items = items;
        this.bytes = bytes;
    }
}

export class Growth {
    // One skips an empty builder or its append. A larger number names
    // the builder result supplied directly by the full part.
    private spreads: Uint32Vector;
    private group: Uint32Vector;
    private changes: List<Change>;
    private flags: Uint32Vector;

    constructor(source: Source) {
        const code: borrow<Verified> = source.code;
        const allOperations = code.body.operationCount();
        this.group = new Uint32Vector(allOperations);
        this.changes = createList<Change>();
        this.flags = new Uint32Vector(allOperations);
        this.spreads = new Uint32Vector(allOperations);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<ArrayBuild>(op) && op.elements.count === 0) {
                this.single(source, id, op);
            }
        }
        if (code.prefixRowCount() === 0) {
            return;
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (is<Write>(code.body.row(id).operation)) {
                this.index(source, id);
            }
        }
    }

    private single(this: mut<Growth>, source: Source, id: OperationId, build: ArrayBuild): void {
        const shape = source.layout.shapes.at(build.type);
        if (
            !is<ListShape>(shape) ||
            shape.packed ||
            !same(source.layout, shape.element) ||
            source.layout.releasing.has(shape.element) ||
            source.layout.outside.gives(build.type)
        ) {
            return;
        }
        const code: borrow<Verified> = source.code;
        const read = directNext(code, id);
        if (read === null || !is<Borrow>(code.body.row(read).operation)) {
            return;
        }
        const at = directNext(code, read);
        if (at === null) {
            return;
        }
        const part = code.body.row(at).operation;
        if (!is<Call>(part) || part.inputs.count !== 1) {
            return;
        }
        const target = part.target;
        const result = part.result;
        if (
            !is<MachineTarget>(target) ||
            !is<SliceAction>(target.operation) ||
            !slicePart.same(target.operation.action) ||
            !target.type.same(build.type) ||
            result === null
        ) {
            return;
        }
        const dest = directNext(code, at);
        if (dest === null) {
            return;
        }
        const loan = code.body.row(dest).operation;
        if (!is<Borrow>(loan)) {
            return;
        }
        const owner = wholeSlot(code.body, loan.place);
        if (owner === null || !owner.same(build.result)) {
            return;
        }
        const insert = directNext(code, dest);
        if (insert === null) {
            return;
        }
        const append = code.body.row(insert).operation;
        if (!is<Call>(append) || append.inputs.count !== 3) {
            return;
        }
        const call = append.target;
        if (!is<MachineTarget>(call) || !is<ListAction>(call.operation) || !listAppend.same(call.operation.action)) {
            return;
        }
        const into = code.body.taken(code.body.at(append.inputs, 0));
        const items = code.body.taken(code.body.at(append.inputs, 2));
        if (!is<Id<Slot>>(into) || !into.same(loan.result) || !is<Id<Slot>>(items) || !items.same(result)) {
            return;
        }
        const next = directNext(code, insert);
        if (next === null) {
            return;
        }
        const write = code.body.row(next).operation;
        if (!is<Write>(write)) {
            return;
        }
        const prefix = code.prefix(next);
        for (let i: uint32 = 0; i < prefix.count; i += 1) {
            if (code.prefixRow(code.at(prefix, i)).canGive) {
                return;
            }
        }
        const value = write.value;
        if (!is<Id<Slot>>(value) || !value.same(build.result)) {
            return;
        }
        this.spreads.extend(insert.position + 1);
        this.spreads.replace(id.position, 1);
        this.spreads.replace(at.position, build.result.position + 2);
        this.spreads.replace(dest.position, 1);
        this.spreads.replace(insert.position, 1);
    }

    omitted(id: OperationId): boolean {
        return id.position < this.spreads.count() && this.spreads.at(id.position) === 1;
    }

    spread(id: OperationId): SlotId | null {
        const slot: uint32 = id.position < this.spreads.count() ? this.spreads.at(id.position) : 0;
        return slot < 2 ? null : new Id<Slot>(slot - 2);
    }

    // The prefix starts at the delivery into Write. The first Arm encloses
    // its alternatives. A choice confined to a suffix has no such link.
    private index(this: mut<Growth>, source: Source, write: OperationId): void {
        const code: borrow<Verified> = source.code;
        const rows = code.prefix(write);
        const group = rowCount(this.changes) + 1;
        let choice: OperationId | null = null;
        let items: TypeId | null = null;
        let bytes: TypeId | null = null;
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const row = code.prefixRow(code.at(rows, i));
            if (choice === null && row.sources.count !== 0) {
                const first = code.source(code.at(row.sources, 0));
                if (is<Arm>(first)) {
                    choice = first.choice;
                }
            }
            if (!row.canGive) {
                continue;
            }
            const operation = code.body.row(row.step).operation;
            if (!is<Call>(operation)) {
                continue;
            } // Native strings already share the prefix.
            const target = operation.target;
            if (!is<MachineTarget>(target)) {
                throw new Error("Expected a prefix append");
            }
            const shape = source.layout.shapes.at(target.type);
            if (!is<ListShape>(shape)) {
                throw new Error("Expected a list prefix");
            }
            if (shape.packed) {
                bytes = target.type;
            } else {
                items = target.type;
            }
            const allOperations = code.body.operationCount();
            this.group.extend(allOperations);
            this.group.replace(row.step.position, group);
        }
        if (items === null && bytes === null) {
            return;
        }
        this.group.replace(write.position, group);
        if (choice !== null) {
            this.group.replace(choice.position, group);
        }
        appendRow(this.changes, new Change(items, bytes));
        this.flags.append(0);
    }

    private at(id: OperationId): uint32 {
        return this.group.count() === 0 ? 0 : this.group.at(id.position);
    }

    gives(id: OperationId): boolean {
        return this.at(id) !== 0;
    }

    choose(this: mut<Growth>, frame: mut<Frame>, id: OperationId): void {
        const group = this.at(id);
        if (group === 0) {
            return;
        }
        const zero = integer(frame.link.tree, 0);
        const flag = variable(frame, null, zero);
        this.flags.replace(group - 1, flag.position + 1);
    }

    private flag(group: uint32): ExpressionId | null {
        const position = this.flags.at(group - 1);
        return position === 0 ? null : new Id<Expression>(position - 1);
    }

    supplied(frame: mut<Frame>, id: OperationId, target: MachineTarget): void {
        const group = this.at(id);
        const flag = this.flag(group);
        if (flag !== null) {
            const bytes = rowAt(this.changes, group - 1).bytes;
            const code: uint32 = bytes !== null && bytes.same(target.type) ? 2 : 1;
            const selected = integer(frame.link.tree, code);
            assign(frame, flag, selected);
        }
    }

    install(frame: mut<Frame>, source: Source, id: OperationId, write: Write): IdList<Statement> {
        const group = this.at(id);
        const change = rowAt(this.changes, group - 1);
        const target = placeValue(frame, source, write.place);
        const input = incoming(frame, source, write.value, false);
        const saved = frame.keep(input.value, null);
        const type = takenType(source.program, source.code.body, write.value);
        const tagged = source.layout.shapes.tagged(type);
        const list = tagged ? member(frame.link.tree, target, "value") : target;
        const suffix = tagged ? member(frame.link.tree, saved, "value") : saved;
        const flag = this.flag(group);
        const items = change.items;
        const bytes = change.bytes;
        const first = items ?? bytes;
        if (first === null) {
            throw new Error("Expected a supplying list");
        }
        frame.enter();
        if (flag === null) {
            grow(frame, source, first, list, suffix);
            return frame.leave();
        }
        frame.enter();
        assign(frame, target, saved);
        const ordinary = finished(frame);
        frame.enter();
        grow(frame, source, first, list, suffix);
        if (items !== null && bytes !== null) {
            const plain = finished(frame);
            frame.enter();
            grow(frame, source, bytes, list, suffix);
            const packed = finished(frame);
            frame.enter();
            const one = integer(frame.link.tree, 1);
            const selected = binary(frame.link.tree, operatorEqual, flag, one);
            frame.statement(new If(selected, plain, packed));
        }
        const reuse = finished(frame);
        frame.statement(new If(flag, reuse, ordinary));
        return frame.leave();
    }
}

function finished(frame: mut<Frame>): Block {
    const rows = frame.leave();
    return frame.link.tree.block(rows);
}

function grow(frame: mut<Frame>, source: Source, type: TypeId, list: ExpressionId, suffix: ExpressionId): void {
    const whole = new Whole(frame, source, type, suffix);
    let inputs = whole.behind(frame, list);
    const shape = source.layout.shapes.at(type);
    const bytes = is<ListShape>(shape) && shape.packed;
    if (!bytes) {
        inputs.append(nothing(frame.link.tree));
    }
    const value = frame.link.invoke(bytes ? runtimeAppendBytes : runtimeAppendAll, inputs);
    frame.statement(new Evaluate(value));
}
