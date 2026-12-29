import { fieldMember } from "../../tree/expression.js";
import { identity } from "../../layout/class.js";
import type { Shapes } from "../../layout/size.js";
import { optionalTags } from "../values/union.js";
import type { OperationId } from "@core/operations/operation";
import { pattern } from "@program/reads/pattern";
import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import { Type } from "../../tree/type.js";
import { sequenceType } from "../../layout/shape.js";
import { armTag } from "../../layout/union.js";
import type { UnpackList, Unpack } from "@core/operations/parts";
import { OptionalElement, CollectionCall, localLiteral, Member, Reference } from "../../tree/expression.js";
import { Assign, ReleaseValue } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

export function unpack(program: Program, rows: Body, operation: Unpack, routine: mut<Routine>): void {
    for (let i: uint32 = 0; i < operation.parts.count; i += 1) {
        const slot = rows.at(operation.parts, i);
        let value = new Reference(operation.value.position);
        const owner = rows.slot(operation.value).type;
        if (identity(program, owner)) {
            value.fields.push(new Member("object", owner.position));
        }
        value.fields.push(fieldMember(owner.position, i));
        const output = routine.slots[slot.position];
        const loan = output.mode !== "";
        if (loan) {
            value.fields.push(new Member("Value", null));
        }
        const install = !loan && output.type.storage();
        value.take = install;
        let assign = new Assign(slot.position, move(value));
        assign.install = install;
        assign.bind = loan;
        routine.add(move(assign));
    }
}

function range(destination: uint32, source: uint32, start: uint32, end: uint32, routine: mut<Routine>): void {
    if (start >= end) {
        return;
    }
    let append = new CollectionCall(destination, "", "Range");
    append.arguments.push(new Reference(source));
    append.arguments.push(localLiteral(new Type("uint"), 0, start));
    append.arguments.push(localLiteral(new Type("uint"), 0, end));
    routine.add(new Assign(null, move(append)));
}

function clear(slot: uint32, routine: mut<Routine>): void {
    routine.add(new ReleaseValue(new Reference(slot), null, true));
}

export function unpackList(
    shapes: Shapes,
    rows: Body,
    row: UnpackList,
    id: OperationId,
    routine: mut<Routine>,
): boolean {
    const program: borrow<Program> = shapes.program;
    const type = rows.slot(row.value).type;
    const form = sequenceType(shapes, type);
    if (form === null || !form.block) {
        return false;
    }
    const slot = row.value.position;
    const count = row.count;
    const skipped = row.others.skipped;
    const tail = row.others.tail;
    if (count !== null) {
        routine.add(new Assign(count.position, new CollectionCall(slot, "", "Count")));
    }
    if (skipped !== null) {
        clear(skipped.position, routine);
    }
    const element = program.types.argument(type, 0);
    const partition = pattern(rows, id);
    if (tail !== null) {
        clear(tail.position, routine);
    }
    for (let i: uint32 = 0; i < partition.count(); i += 1) {
        const part = partition.at(i);
        const destination = part.destination;
        if (destination !== null) {
            range(destination.position, slot, part.first, part.after ?? 4294967295, routine);
        }
    }
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        const named = rows.element(rows.at(row.named, i));
        const target = named.slot.position;
        if (count === null && rows.slot(named.slot).type.same(element)) {
            let at = new CollectionCall(slot, "", "TakeAt");
            at.arguments.push(localLiteral(new Type("uint"), 0, named.position));
            let take = new Assign(target, move(at));
            take.install = form.ownsElements();
            routine.add(move(take));
        } else {
            const result = routine.slots[target].type;
            let read = new OptionalElement(slot, named.position, result, armTag(program, element));
            read.tags = optionalTags(program, element);
            let get = new Assign(target, move(read));
            get.install = result.storage();
            routine.add(move(get));
        }
    }
    if (form.ownsElements() || form.policy !== null) {
        for (let i = partition.count(); i > 0; i -= 1) {
            const part = partition.at(i - 1);
            const after: uint32 = part.after ?? 4294967295;
            if (part.destination !== null || part.first >= after) {
                continue;
            }
            let call = new CollectionCall(slot, "", "EndRange");
            call.arguments.push(localLiteral(new Type("uint"), 0, part.first));
            call.arguments.push(localLiteral(new Type("uint"), 0, after));
            routine.add(new Assign(null, move(call)));
        }
    }
    routine.add(new Assign(null, new CollectionCall(slot, "", "FinishUnpack")));
    return true;
}
