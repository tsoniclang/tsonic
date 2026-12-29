import { Forms } from "../types/typing.js";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { ArrayFill, type ArrayBuild } from "@core/operations/build";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { zeros } from "./constant.js";
import { kindArray, kindList } from "@types/domains/domains";
import { type Expression, Vector } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

export function array(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    row: ArrayBuild | ArrayFill,
): Assign | null {
    if (is<ArrayFill>(row)) {
        const filled = zeros(tree, new Forms(program, frame.layout), row.type, null);
        if (filled === null) {
            return null;
        }
        return new Assign(frame.name(row.result), filled);
    }
    const fixed = program.types.kind(row.type).same(kindArray);
    if (!fixed && !program.types.kind(row.type).same(kindList)) {
        return null;
    }
    let values = new IdList<Expression>();
    for (let i: uint32 = 0; i < row.elements.count; i += 1) {
        const item = code.body.taken(code.body.at(row.elements, i));
        const value = taken(tree, frame, program, item);
        if (value === null) {
            return null;
        }
        values.append(value);
    }
    const run = tree.expressions.run(values);
    return new Assign(frame.name(row.result), tree.expressions.add(new Vector(run, fixed)));
}
