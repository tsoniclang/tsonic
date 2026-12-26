import { kindSlice } from "@types/domains/domains";
import { storage } from "../../layout/shape.js";
import type { BodyRows } from "@core/bodies/body";
import { wholeSlot } from "@core/bodies/fillers";
import { test, widenValue } from "../values/union.js";
import { Test } from "@core/operations/compute";
import { joinText } from "../values/text.js";
import { BodyList } from "@program/rows/body-list";
import { Type } from "../../tree/type.js";
import { ClosureBuild, Join, Begin, Widen } from "@core/operations/build";
import type { Operation } from "@core/operations/operation";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Program } from "@program/rows/program";
import { Literal, Reference } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { operand, whole } from "../slots/operand.js";
import { placeValue } from "../values/place.js";
import { begin } from "./build.js";
import { compute } from "./compute.js";

export function transfer(program: Program, rows: BodyRows, row: Operation): Assign | null {
    if (is<ClosureBuild>(row)) {
        if (row.captures.count !== 0) return null;
        const bodies = new BodyList(program);
        return new Assign(row.result.position, new Literal(new Type("uint"), 0, bodies.closure(row.body)));
    }
    if (is<Join>(row)) return joinText(program, rows, row);
    if (is<Test>(row)) return test(program, rows, row);
    if (is<Widen>(row)) return widenValue(program, rows, row);
    if (is<Begin>(row)) return begin(program, row);
    if (is<Write>(row)) {
        const target = placeValue(program, rows, row.place);
        let value = whole(program, row.value);
        if (target === null || value === null) return null;
        const slot = wholeSlot(rows, row.place);
        const bind = slot !== null && !rows.slots.at(slot).content.owned() && !program.types.kind(rows.slots.at(slot).type).same(kindSlice);
        const install = !bind && !target.address && storage(program, rows.places.at(row.place).type);
        if ((target.address || bind) && !is<Reference>(value)) return null;
        if (install && is<Reference>(value)) value.take = true;
        let assign = new Assign(move(target), move(value));
        assign.bind = bind;
        assign.install = install;
        return move(assign);
    }
    if (is<Copy>(row) || is<Move>(row) || is<Borrow>(row)) {
        let value = operand(program, rows, row.place);
        if (value === null) return null;
        const result = rows.slots.at(row.result);
        const bind = !result.content.owned() && !program.types.kind(result.type).same(kindSlice);
        const install = !bind && storage(program, result.type);
        if (bind && !is<Reference>(value)) return null;
        if (install && is<Reference>(value)) {
            value.retain = is<Copy>(row);
            value.take = !value.retain;
        }
        let assign = new Assign(row.result.position, move(value));
        assign.bind = bind;
        assign.install = install;
        return move(assign);
    }
    return compute(program, rows, row);
}
