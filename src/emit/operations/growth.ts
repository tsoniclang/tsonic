import type { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Arm, type Verified } from "@core/bodies/verified";
import { BuiltInTarget, Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { Write } from "@core/operations/transfer";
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
    private group: Uint32Vector;
    private changes: List<Change>;
    private flags: Uint32Vector;

    constructor(source: Source) {
        const code: borrow<Verified> = source.code;
        const allOperations = code.body.operationCount();
        this.group = new Uint32Vector(allOperations);
        this.changes = createList<Change>();
        this.flags = new Uint32Vector(allOperations);
        if (code.prefixRowCount() === 0) return;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (is<Write>(code.body.row(id).operation)) this.index(source, id);
        }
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
                if (is<Arm>(first)) choice = first.choice;
            }
            if (!row.canGive) continue;
            const operation = code.body.row(row.step).operation;
            if (!is<Call>(operation)) continue; // Native strings already share the prefix.
            const target = operation.target;
            if (!is<BuiltInTarget>(target)) throw new Error("Expected a prefix append");
            const shape = source.layout.shapes.at(target.type);
            if (!is<ListShape>(shape)) throw new Error("Expected a list prefix");
            if (shape.packed) bytes = target.type;
            else items = target.type;
            const allOperations = code.body.operationCount();
            this.group.extend(allOperations);
            this.group.replace(row.step.position, group);
        }
        if (items === null && bytes === null) return;
        this.group.replace(write.position, group);
        if (choice !== null) this.group.replace(choice.position, group);
        appendRow(this.changes, new Change(items, bytes));
        this.flags.append(0);
    }

    private at(id: OperationId): uint32 {
        return this.group.count() === 0 ? 0 : this.group.at(id.position);
    }

    gives(id: OperationId): boolean { return this.at(id) !== 0; }

    choose(this: mut<Growth>, frame: mut<Frame>, id: OperationId): void {
        const group = this.at(id);
        if (group === 0) return;
        const zero = integer(frame.link.tree, 0);
        const flag = variable(frame, null, zero);
        this.flags.replace(group - 1, flag.position + 1);
    }

    private flag(group: uint32): ExpressionId | null {
        const position = this.flags.at(group - 1);
        return position === 0 ? null : new Id<Expression>(position - 1);
    }

    supplied(frame: mut<Frame>, id: OperationId, target: BuiltInTarget): void {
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
        if (first === null) throw new Error("Expected a supplying list");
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
    if (!bytes) inputs.append(nothing(frame.link.tree));
    const value = frame.link.invoke(bytes ? runtimeAppendBytes : runtimeAppendAll, inputs);
    frame.statement(new Evaluate(value));
}
