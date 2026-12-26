import type { Constant } from "@core/storage/constant";
import { loan, lend } from "../../layout/loan.js";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { kindCallable, kindInterface, kindSlice } from "@types/domains/domains";
import { movableOnly, storage } from "../../layout/shape.js";
import type { BodyRows } from "@core/bodies/body";
import { wholeSlot } from "@core/bodies/fillers";
import { test, widenValue } from "../values/union.js";
import { Test } from "@core/operations/compute";
import { joinText } from "../values/text.js";
import { Join, Begin, Widen } from "@core/operations/build";
import type { Operation } from "@core/operations/operation";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Program } from "@program/rows/program";
import { Reference } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { operand, whole } from "../slots/operand.js";
import { placeValue } from "../values/place.js";
import { begin } from "./build.js";
import { compute } from "./compute.js";

export function transfer(program: Program, rows: BodyRows, row: Operation): Assign | null {
    if (is<Join>(row)) return joinText(program, rows, row);
    if (is<Test>(row)) return test(program, rows, row);
    if (is<Widen>(row)) return widenValue(program, rows, row);
    if (is<Begin>(row)) return begin(program, row);
    if (is<Write>(row)) {
        const target = placeValue(program, rows, row.place);
        const slot = wholeSlot(rows, row.place);
        const given = row.value;
        const stable = slot !== null && rows.slots.at(slot).content.read() && is<Id<Constant>>(given);
        let value = stable ? new Reference(given.position) : whole(program, given);
        if (target === null || value === null) return null;
        if (stable && is<Reference>(value)) value.constant = true;
        if (slot !== null && loan(program, rows.slots.at(slot).type, rows.slots.at(slot).content.read())) {
            if (!is<Reference>(value)) return null;
            value.lend = lend(rows, value);
            return new Assign(move(target), move(value));
        }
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
        if (loan(program, result.type, result.content.read())) {
            if (!is<Reference>(value)) return null;
            value.lend = lend(rows, value);
            return new Assign(row.result.position, move(value));
        }
        const bind = !result.content.owned() && !program.types.kind(result.type).same(kindSlice);
        const install = !bind && storage(program, result.type);
        if (bind && !is<Reference>(value)) return null;
        if (is<Copy>(row) && (program.rows.shared(result.type) || movableOnly(program, result.type))) return null;
        if (install && is<Reference>(value)) {
            if (is<Copy>(row) && (program.types.kind(result.type).same(kindCallable) || program.types.kind(result.type).same(kindInterface))) return null;
            if (value.constant && is<Move>(row)) return null;
            value.retain = is<Copy>(row);
            value.take = !value.retain;
        }
        if (is<Copy>(row) && is<Reference>(value) && !value.constant && value.fields.count === 0 &&
            loan(program, result.type, rows.slots.at(new Id<Slot>(value.slot)).content.read())) {
            value.retain = false;
            value.materialize = result.type.position;
        }
        let assign = new Assign(row.result.position, move(value));
        assign.bind = bind;
        assign.install = install;
        return move(assign);
    }
    return compute(program, rows, row);
}
