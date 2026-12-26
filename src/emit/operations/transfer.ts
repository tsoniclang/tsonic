import type { BodyRows } from "@core/bodies/body";
import { placeValue } from "../values/place.js";
import { Begin } from "@core/operations/build";
import { begin } from "./build.js";
import type { Operation } from "@core/operations/operation";
import { Copy, Move, Write } from "@core/operations/transfer";
import type { Program } from "@program/rows/program";
import { Assign } from "../../tree/statement.js";
import { operand, whole } from "../slots/operand.js";
import { compute } from "./compute.js";

export function transfer(program: Program, rows: BodyRows, row: Operation): Assign | null {
    if (is<Begin>(row)) return begin(row);
    if (is<Write>(row)) {
        const target = placeValue(rows, row.place);
        const value = whole(program, row.value);
        if (target === null || value === null) return null;
        return new Assign(move(target), move(value));
    }
    if (is<Copy>(row) || is<Move>(row)) {
        const value = operand(program, rows, row.place);
        if (value === null) return null;
        return new Assign(row.result.position, move(value));
    }
    return compute(program, rows, row);
}
