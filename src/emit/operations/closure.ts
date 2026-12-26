import type { Verified } from "@core/bodies/verified";
import type { ClosureBuild } from "@core/operations/build";
import type { Program } from "@program/rows/program";
import type { mut } from "@platform/core";
import { arrowPath, closureName } from "../../selection/names.js";
import { FunctionValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

export function closure(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: ClosureBuild): Assign | null {
    const body = program.rows.closures.at(row.body);
    if (row.captures.count !== 0 || body.code.body.captures.count !== 0) return null;
    const id = code.body.rows.slots.at(row.result).type;
    const value = new FunctionValue(arrowPath(id), closureName(row.body), body.signature.inputs.count, body.code.facts.fails);
    return new Assign(frame.name(row.result), tree.expressions.add(value));
}
