import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { Join } from "@core/operations/build";
import { type Constant, ScalarConstant, TextConstant } from "@core/storage/constant";
import type { Taken } from "@core/storage/place";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { floating, kindBoolean, kindIndex, kindString, numeric } from "@types/domains/domains";
import { type Expression, Template } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

function printable(program: Program, code: Verified, value: Taken): boolean {
    if (is<Id<Constant>>(value)) {
        const row = program.rows.constants.at(value);
        if (!is<ScalarConstant>(row)) return is<TextConstant>(row);
        const domain = numeric(row.value.kind);
        return domain === null || !floating(domain);
    }
    const kind = program.types.kind(code.body.rows.slots.at(value).type);
    const domain = numeric(kind);
    if (domain !== null) return !floating(domain);
    return kind.same(kindBoolean) || kind.same(kindString) || kind.same(kindIndex);
}

export function join(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Join): Assign | null {
    let parts = new IdList<Expression>();
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        const input = code.body.rows.taken.at(code.body.rows.pool.at(row.parts, i));
        if (!printable(program, code, input)) return null;
        const part = taken(tree, frame, program, input);
        if (part === null) return null;
        parts.append(part);
    }
    const run = tree.expressions.run(parts);
    return new Assign(frame.name(row.result), tree.expressions.add(new Template(run)));
}
