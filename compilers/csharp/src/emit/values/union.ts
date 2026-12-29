import type { Shapes } from "../../layout/size.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Body } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import type { Widen } from "@core/operations/build";
import type { Test } from "@core/operations/compute";
import type { Program } from "@program/rows/program";
import { descriptorConversion } from "../../layout/view.js";
import { armTag, tagged } from "../../layout/union.js";
import { armType, storage } from "../../layout/shape.js";
import { projection } from "./place.js";
import { Member, Reference, Aggregate, ArmTest, localLiteral, Widening } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { operand, argumentValue } from "../slots/operand.js";

export function optionalTags(program: Program, element: TypeId): uint32[] {
    let tags: uint32[] = [];
    if (tagged(program, element)) {
        for (let i: uint32 = 0; i < program.types.memberCount(element); i += 1) {
            tags.push(armTag(program, program.types.member(element, i)));
        }
    }
    return move(tags);
}

export function test(shapes: Shapes, rows: Body, operation: Test): Assign | null {
    const program: borrow<Program> = shapes.program;
    const place = rows.place(operation.place);
    const source = operand(shapes, rows, operation.place);
    if (source === null) {
        return null;
    }
    let check = new ArmTest(move(source));
    let matches = false;
    for (let i: uint32 = 0; i < operation.arms.count; i += 1) {
        const type = rows.at(operation.arms, i);
        check.tags.push(armTag(program, type));
        if (type.same(place.type)) {
            matches = true;
        }
    }
    if (!tagged(program, place.type)) {
        return new Assign(operation.result.position, localLiteral(new Type("bool"), 0, matches ? 1 : 0));
    }
    return new Assign(operation.result.position, move(check));
}

export function widenValue(shapes: Shapes, code: Verified, id: OperationId, operation: Widen): Assign | null {
    const program: borrow<Program> = shapes.program;
    const closed = code.conversion(id);
    const access = closed.access;
    let source = argumentValue(shapes, operation.value, access.read());
    if (source === null) {
        return null;
    }
    const descriptor = descriptorConversion(program, closed.from, closed.to);
    if (access.read()) {
        if (!is<Reference>(source)) {
            return null;
        }
        if (descriptor) {
            return new Assign(operation.result.position, move(source));
        }
        if (tagged(program, closed.to)) {
            if (!tagged(program, closed.from)) {
                source.arm = armTag(program, closed.from);
                source.scalarArm = armType(shapes, closed.from).scalar;
            } else if (source.constant) {
                source.lend = true;
            }
            return new Assign(operation.result.position, move(source));
        }
        if (!tagged(program, closed.from)) {
            return null;
        }
        const payload = closed.payload;
        const single = payload === null && closed.absent ? closed.to : payload;
        if (single === null) {
            return null;
        }
        const arm = armType(shapes, single);
        if (source.constant) {
            source.fields.push(new Member("Data", null));
            source.fields.push(new Member("a", armTag(program, single)));
        } else {
            source.fields.push(projection(arm));
        }
        let narrow = new Assign(operation.result.position, move(source));
        narrow.bind = !arm.scalar && arm.keyword !== "global::Tsonic.Runtime.Binding";
        return move(narrow);
    }
    if (!access.owned()) {
        return null;
    }
    const owns = storage(shapes, closed.to);
    if (descriptor || closed.from.same(closed.to)) {
        if (owns && is<Reference>(source)) {
            source.take = true;
        }
        let same = new Assign(operation.result.position, move(source));
        same.install = owns;
        return move(same);
    }
    const name = new Type(`T${closed.to.position}`);
    if (!tagged(program, closed.from)) {
        if (!tagged(program, closed.to)) {
            return null;
        }
        let aggregate = new Aggregate(name);
        aggregate.armIndex = armTag(program, closed.from);
        if (storage(shapes, closed.from) && is<Reference>(source)) {
            source.take = true;
        }
        aggregate.items.push(move(source));
        let assign = new Assign(operation.result.position, move(aggregate));
        assign.install = owns;
        return move(assign);
    }
    if (storage(shapes, closed.from) && is<Reference>(source)) {
        source.take = true;
    }
    const destination = tagged(program, closed.to) ? name : null;
    let conversion = new Widening(move(source), destination);
    for (let i: uint32 = 0; i < closed.possible.count; i += 1) {
        conversion.tags.push(armTag(program, code.at(closed.possible, i)));
    }
    let moved = new Assign(operation.result.position, move(conversion));
    moved.install = owns;
    return move(moved);
}
