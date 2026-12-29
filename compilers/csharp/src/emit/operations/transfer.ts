import type { PlaceId } from "@core/storage/place";
import type { Body } from "@core/bodies/body";
import { identity } from "../../layout/class.js";
import type { Shapes } from "../../layout/size.js";
import { loan, lend, carried } from "../../layout/loan.js";
import { tagged } from "../../layout/union.js";
import { kindCallable, kindInterface } from "@types/domains/domains";
import { movableOnly, storage } from "../../layout/shape.js";
import type { Verified } from "@core/bodies/verified";
import { wholeSlot } from "@core/bodies/fillers";
import { test, widenValue } from "../values/union.js";
import { Test } from "@core/operations/compute";
import { Begin, Widen } from "@core/operations/build";
import type { Operation, OperationId } from "@core/operations/operation";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Program } from "@program/rows/program";
import { Reference } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { operand, argumentValue } from "../slots/operand.js";
import { placeValue } from "../values/place.js";
import { begin } from "./build.js";
import { compute } from "./compute.js";

export function transfer(
    shapes: Shapes,
    code: Verified,
    id: OperationId,
    row: Operation,
    copies: Map<uint32, PlaceId> | null,
): Assign | null {
    const rows: borrow<Body> = code.body;
    const program: borrow<Program> = shapes.program;
    if (is<Test>(row)) {
        return test(shapes, rows, row);
    }
    if (is<Widen>(row)) {
        return widenValue(shapes, code, id, row);
    }
    if (is<Begin>(row)) {
        return begin(shapes, row);
    }
    if (is<Write>(row)) {
        const target = placeValue(shapes, rows, row.place);
        const slot = wholeSlot(rows, row.place);
        if (target === null) {
            return null;
        }
        const stable = target.address || target.descriptor || (slot !== null && rows.slot(slot).content.read());
        let value = argumentValue(shapes, row.value, stable);
        if (value === null) {
            return null;
        }
        if (target.descriptor) {
            if (!is<Reference>(value)) {
                return null;
            }
            value.lend = lend(rows, value);
            return new Assign(move(target), move(value));
        }
        const bind =
            slot !== null &&
            !rows.slot(slot).content.owned() &&
            !carried(program, rows.slot(slot).type, rows.slot(slot).content.read());
        const place = rows.place(row.place);
        const install =
            !bind &&
            !target.address &&
            !target.borrowed &&
            (slot === null || rows.slot(slot).content.owned()) &&
            storage(shapes, place.type);
        if ((target.address || bind) && !is<Reference>(value)) {
            return null;
        }
        if (install && is<Reference>(value)) {
            value.take = true;
        }
        let assign = new Assign(move(target), move(value));
        assign.bind = bind;
        assign.install = install;
        return move(assign);
    }
    if (is<Copy>(row) || is<Move>(row) || is<Borrow>(row)) {
        let value = operand(shapes, rows, row.place);
        if (value === null) {
            return null;
        }
        const result = rows.slot(row.result);
        if (loan(program, result.type, result.content.read())) {
            if (!is<Reference>(value)) {
                return null;
            }
            value.lend = lend(rows, value);
            return new Assign(row.result.position, move(value));
        }
        const bind = !result.content.owned() && !carried(program, result.type, result.content.read());
        const install = result.content.owned() && storage(shapes, result.type);
        if (bind && !is<Reference>(value)) {
            return null;
        }
        if (
            is<Copy>(row) &&
            !tagged(program, result.type) &&
            (identity(program, result.type) || movableOnly(shapes, result.type))
        ) {
            return null;
        }
        if (install && is<Reference>(value)) {
            if (
                is<Copy>(row) &&
                (program.types.kind(result.type).same(kindCallable) ||
                    program.types.kind(result.type).same(kindInterface))
            ) {
                return null;
            }
            if (value.constant && is<Move>(row)) {
                return null;
            }
            value.retain = is<Copy>(row);
            value.take = !value.retain;
        }
        if (is<Copy>(row) && is<Reference>(value) && value.descriptor) {
            value.retain = false;
            value.materialize = result.type.position;
        }
        let assign = new Assign(row.result.position, move(value));
        assign.bind = bind;
        assign.install = install;
        return move(assign);
    }
    return compute(shapes, rows, row, copies);
}
