import type { BodyRows } from "@core/bodies/body";
import { wholeSlot } from "@core/bodies/fillers";
import type { Operation } from "@core/operations/operation";
import { Copy, Move, Write } from "@core/operations/transfer";
import type { Program } from "@program/rows/program";
import { Assign } from "../../tree/statement.js";
import { operand, whole } from "../slots/operand.js";
import { compute } from "./compute.js";

export function transfer(program: Program, rows: BodyRows, row: Operation): Assign | null {
    if (is<Write>(row)) {
        const target = wholeSlot(rows, row.place);
        const value = whole(program, row.value);
        if (target === null || value === null) return null;
        return new Assign(target.position, value);
    }
    if (is<Copy>(row) || is<Move>(row)) {
        const value = operand(program, rows, row.place);
        if (value === null) return null;
        return new Assign(row.result.position, value);
    }
    return compute(program, rows, row);
}
