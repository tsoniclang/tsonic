import type { Verified } from "@core/bodies/verified";
import { Copy, Move, Write } from "@core/operations/transfer";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindError, kindString } from "@types/domains/domains";
import { Cloned, Variable } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken, whole } from "../slots/operand.js";

export function transfer(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Copy | Move | Write): Assign | null {
    const slot = whole(code, row.place);
    if (slot === null) return null;
    if (is<Write>(row)) {
        if (row.view !== null) return null;
        const value = taken(tree, frame, program, row.value);
        if (value === null) return null;
        return new Assign(frame.name(slot), value);
    }
    const variable = tree.expressions.add(new Variable(frame.name(slot)));
    const kind = program.types.kind(code.body.rows.slots.at(slot).type);
    if (is<Copy>(row) && (kind.same(kindString) || kind.same(kindError))) {
        return new Assign(frame.name(row.result), tree.expressions.add(new Cloned(variable)));
    }
    return new Assign(frame.name(row.result), variable);
}
