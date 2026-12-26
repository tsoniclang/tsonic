import type { Shapes } from "../../layout/size.js";
import type { TypeId } from "@types/rows/type-rows";
import type { BodyRows } from "@core/bodies/body";
import type { Widen } from "@core/operations/build";
import type { Test } from "@core/operations/compute";
import type { Program } from "@program/rows/program";
import { armTag, includes, tagged } from "../../layout/union.js";
import { armType, storage } from "../../layout/shape.js";
import { projection } from "./place.js";
import { Member, Reference, Aggregate, ArmTest, Literal, Widening } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { operand, argumentValue } from "../slots/operand.js";

export function optionalTags(program: Program, element: TypeId): uint32[] {
    let tags: uint32[] = [];
    if (tagged(program, element)) {
        for (let i: uint32 = 0; i < program.types.memberCount(element); i += 1) {
            tags.add(armTag(program, program.types.member(element, i)));
        }
    }
    return move(tags);
}

export function test(shapes: Shapes, rows: BodyRows, operation: Test): Assign | null {
    const program: borrow<Program> = shapes.program;
    const place = rows.places.at(operation.place);
    const source = operand(shapes, rows, operation.place);
    if (source === null) return null;
    let check = new ArmTest(move(source));
    let matches = false;
    for (let i: uint32 = 0; i < operation.arms.count; i += 1) {
        const type = rows.pool.at(operation.arms, i);
        check.tags.add(armTag(program, type));
        if (type.same(place.type)) matches = true;
    }
    if (!tagged(program, place.type)) return new Assign(operation.result.position, new Literal(new Type("bool"), 0, matches ? 1 : 0));
    return new Assign(operation.result.position, move(check));
}

export function widenValue(shapes: Shapes, rows: BodyRows, operation: Widen): Assign | null {
    const program: borrow<Program> = shapes.program;
    const access = rows.slots.at(operation.result).content;
    let source = argumentValue(shapes, operation.value, access.read());
    if (source === null) return null;
    if (access.read()) {
        if (!is<Reference>(source)) return null;
        if (tagged(program, operation.to)) {
            if (!tagged(program, operation.from)) {
                source.arm = armTag(program, operation.from);
                source.scalarArm = armType(shapes, operation.from).scalar;
            }
            else if (source.constant) source.lend = true;
            return new Assign(operation.result.position, move(source));
        }
        if (!tagged(program, operation.from)) return null;
        const arm = armType(shapes, operation.to);
        if (source.constant) {
            source.fields.add(new Member("Data", null));
            source.fields.add(new Member("a", armTag(program, operation.to)));
        } else source.fields.add(projection(arm));
        let narrow = new Assign(operation.result.position, move(source));
        narrow.bind = !arm.scalar && arm.keyword !== "Binding";
        return move(narrow);
    }
    if (!access.owned()) return null;
    const owns = storage(shapes, operation.to);
    if (operation.from.same(operation.to)) {
        if (owns && is<Reference>(source)) source.take = true;
        let same = new Assign(operation.result.position, move(source));
        same.install = owns;
        return move(same);
    }
    const name = new Type(`T${operation.to.position}`);
    if (!tagged(program, operation.from)) {
        if (!tagged(program, operation.to)) return null;
        let aggregate = new Aggregate(name);
        aggregate.armIndex = armTag(program, operation.from);
        if (storage(shapes, operation.from) && is<Reference>(source)) source.take = true;
        aggregate.items.add(move(source));
        let assign = new Assign(operation.result.position, move(aggregate));
        assign.install = owns;
        return move(assign);
    }
    if (storage(shapes, operation.from) && is<Reference>(source)) source.take = true;
    const destination = tagged(program, operation.to) ? name : null;
    let conversion = new Widening(move(source), destination);
    for (let i: uint32 = 0; i < program.types.memberCount(operation.from); i += 1) {
        const arm = program.types.member(operation.from, i);
        if (includes(program, operation.to, arm)) conversion.tags.add(armTag(program, arm));
    }
    let moved = new Assign(operation.result.position, move(conversion));
    moved.install = owns;
    return move(moved);
}
