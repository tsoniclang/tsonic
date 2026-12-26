import type { Verified } from "@core/bodies/verified";
import type { Widen } from "@core/operations/build";
import type { Test } from "@core/operations/compute";
import type { mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { absence, onlyArm } from "../../layout/union.js";
import { Method, Optional } from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";
import { Access, place } from "./place.js";

export function widen(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Widen): Assign | null {
    const arm = onlyArm(program, row.to);
    if (arm === null || !code.body.rows.slots.at(row.result).content.owned()) return null;
    const result = frame.name(row.result);
    if (absence(program, row.from)) return new Assign(result, tree.expressions.add(new Optional(null)));
    const value = taken(tree, frame, program, row.value);
    if (value === null) return null;
    if (row.from.same(row.to)) return new Assign(result, value);
    if (!row.from.same(arm)) return null;
    return new Assign(result, tree.expressions.add(new Optional(value)));
}

export function test(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Test): Assign | null {
    if (row.shape !== null) return null;
    const type = code.body.rows.places.at(row.place).type;
    const arm = onlyArm(program, type);
    if (arm === null) return null;
    const value = place(tree, frame, program, code, new Access(row.place, false));
    if (value === null) return null;
    const result = frame.name(row.result);
    if (row.arms.count !== 1) {
        const type = new Type("bool", null, null);
        return new Assign(result, tree.expressions.add(new Literal(type, 0, row.arms.count === 0 ? 0 : 1)));
    }
    const member = code.body.rows.pool.at(row.arms, 0);
    const method = absence(program, member) ? "is_none" : "is_some";
    return new Assign(result, tree.expressions.add(new Method(value, method)));
}
