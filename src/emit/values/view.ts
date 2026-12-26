import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { InterfaceBuild } from "@core/operations/build";
import type { mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindSlice } from "@types/domains/domains";
import { Address, Builtin, type Expression, Load } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

export function view(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: InterfaceBuild): Assign | null {
    const concrete = program.rows.deliveries.at(row.delivery).concrete;
    if (program.types.kind(concrete).same(kindSlice) || row.access.mutable()) return null;
    const value = taken(tree, frame, program, row.value);
    if (value === null) return null;
    const binding = frame.name(row.result);
    if (!row.access.owned()) {
        if (!code.body.rows.slots.at(row.result).content.read()) return null;
        const object = tree.expressions.add(new Load(value));
        return new Assign(binding, tree.expressions.add(new Address(object, false, false)));
    }
    let args = new IdList<Expression>();
    args.append(value);
    const run = tree.expressions.run(args);
    return new Assign(binding, tree.expressions.add(new Builtin("Box::new", run, false)));
}
