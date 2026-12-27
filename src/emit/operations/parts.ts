import { identity } from "../../layout/class.js";
import type { Shapes } from "../../layout/size.js";
import { optionalTags } from "../values/union.js";
import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import { Type } from "../../tree/type.js";
import { sequenceType } from "../../layout/shape.js";
import { armTag } from "../../layout/union.js";
import type { UnpackList, Unpack } from "@core/operations/parts";
import { OptionalElement, CollectionCall, Literal, Member, Reference } from "../../tree/expression.js";
import { Assign, ReleaseValue } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

export function unpack(program: Program, rows: Body, operation: Unpack, routine: mut<Routine>): void {
    for (let i: uint32 = 0; i < operation.parts.count; i += 1) {
        const slot = rows.at(operation.parts, i);
        let value = new Reference(operation.value.position);
        const owner = rows.slot(operation.value).type;
        if (identity(program, owner)) value.fields.add(new Member("object", owner.position));
        value.fields.add(new Member("f", i));
        const output = routine.slots[slot.position];
        const loan = output.mode !== "";
        if (loan) value.fields.add(new Member("Value", null));
        const install = !loan && output.type.storage();
        value.take = install;
        let assign = new Assign(slot.position, move(value));
        assign.install = install;
        assign.bind = loan;
        routine.statements.add(move(assign));
    }
}

function range(destination: uint32, source: uint32, start: uint32, end: uint32, routine: mut<Routine>): void {
    if (start >= end) return;
    let append = new CollectionCall(destination, "", "Range");
    append.arguments.add(new Reference(source));
    append.arguments.add(new Literal(new Type("uint"), 0, start));
    append.arguments.add(new Literal(new Type("uint"), 0, end));
    routine.statements.add(new Assign(null, move(append)));
}

function clear(slot: uint32, routine: mut<Routine>): void {
    routine.statements.add(new ReleaseValue(new Reference(slot), null, true));
}

export function unpackList(shapes: Shapes, rows: Body, row: UnpackList, deferred: boolean, routine: mut<Routine>): boolean {
    const program: borrow<Program> = shapes.program;
    const type = rows.slot(row.value).type;
    const form = sequenceType(shapes, type);
    if (form === null || !form.block) return false;
    const slot = row.value.position;
    const count = row.count;
    const skipped = row.others.skipped;
    const tail = row.others.tail;
    if (count !== null) routine.statements.add(new Assign(count.position, new CollectionCall(slot, "", "Count")));
    if (skipped !== null) clear(skipped.position, routine);
    const element = program.types.argument(type, 0);
    let start: uint32 = 0;
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        const named = rows.element(rows.at(row.named, i));
        if (skipped !== null) range(skipped.position, slot, start, named.position, routine);
        start = named.position + 1;
        const target = named.slot.position;
        if (count === null && rows.slot(named.slot).type.same(element)) {
            let at = new CollectionCall(slot, "", "TakeAt");
            at.arguments.add(new Literal(new Type("uint"), 0, named.position));
            let take = new Assign(target, move(at));
            take.install = form.ownsElements();
            routine.statements.add(move(take));
        } else {
            const result = routine.slots[target].type;
            let read = new OptionalElement(slot, named.position, result, armTag(program, element));
            read.tags = optionalTags(program, element);
            let get = new Assign(target, move(read));
            get.install = result.storage();
            routine.statements.add(move(get));
        }
    }
    if (skipped !== null) range(skipped.position, slot, start, tail === null ? 4294967295 : row.width, routine);
    if (tail !== null) {
        clear(tail.position, routine);
        range(tail.position, slot, row.width, 4294967295, routine);
    }
    if (deferred) return true;
    if (skipped === null && (form.ownsElements() || form.policy !== null)) {
        endUnclaimed(rows, row, false, routine);
        return true;
    }
    routine.statements.add(new Assign(null, new CollectionCall(slot, "", "FinishUnpack")));
    return true;
}

// No named slot or tail participates in the residual end.
export function endUnclaimed(rows: Body, row: UnpackList, collect: boolean, routine: mut<Routine>): void {
    let end: uint32 = row.others.tail === null ? 4294967295 : row.width;
    let count = row.named.count;
    while (true) {
        const next: uint32 = count === 0 ? 0 : rows.element(rows.at(row.named, count - 1)).position;
        const start: uint32 = count === 0 ? 0 : next + 1;
        if (start < end) {
            let call = new CollectionCall(row.value.position, "", "EndRange");
            call.arguments.add(new Literal(new Type("uint"), 0, start));
            call.arguments.add(new Literal(new Type("uint"), 0, end));
            let step = new Assign(null, move(call));
            step.collect = collect;
            routine.statements.add(move(step));
        }
        if (count === 0) break;
        count -= 1;
        end = next;
    }
    routine.statements.add(new Assign(null, new CollectionCall(row.value.position, "", "FinishUnpack")));
}
