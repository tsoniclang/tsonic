import type { BodyRows } from "@core/bodies/body";
import type { Widen } from "@core/operations/build";
import type { Test } from "@core/operations/compute";
import type { Program } from "@program/rows/program";
import { armTag, includes, tagged } from "../../layout/union.js";
import { storage, retainedVariant } from "../../layout/shape.js";
import { Reference, Aggregate, ArmTest, Literal, Widening } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { operand, whole } from "../slots/operand.js";

export function test(program: Program, rows: BodyRows, operation: Test): Assign | null {
    const place = rows.places.at(operation.place);
    const source = operand(program, rows, operation.place);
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

export function widenValue(program: Program, rows: BodyRows, operation: Widen): Assign | null {
    let source = whole(program, operation.value);
    if (source === null || !rows.slots.at(operation.result).content.owned()) return null;
    const owns = storage(program, operation.to);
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
        aggregate.tag = armTag(program, operation.from);
        if (storage(program, operation.from) && is<Reference>(source)) source.take = true;
        aggregate.items.add(move(source));
        let assign = new Assign(operation.result.position, move(aggregate));
        assign.install = owns;
        return move(assign);
    }
    if (retainedVariant(program, operation.from) || owns) return null;
    const destination = tagged(program, operation.to) ? name : null;
    let conversion = new Widening(move(source), destination);
    for (let i: uint32 = 0; i < program.types.memberCount(operation.from); i += 1) {
        const arm = program.types.member(operation.from, i);
        if (includes(program, operation.to, arm)) conversion.tags.add(armTag(program, arm));
    }
    return new Assign(operation.result.position, move(conversion));
}
