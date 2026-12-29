import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { InterfaceBuild } from "@core/operations/build";
import type { mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { readPath } from "../../layout/view.js";
import { concat } from "../../platform/format.js";
import { kindSlice } from "@types/domains/domains";
import { Address, Builtin, type Expression, Load } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

export function view(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    row: InterfaceBuild,
): Assign | null {
    const delivery = program.delivery(row.delivery);
    const slice = program.types.kind(delivery.concrete).same(kindSlice);
    if (row.access.mutable() || (slice && row.access.owned())) {
        return null;
    }
    const value = taken(tree, frame, program, row.value);
    if (value === null) {
        return null;
    }
    const binding = frame.name(row.result);
    if (!row.access.owned()) {
        if (!code.body.slot(row.result).content.read()) {
            return null;
        }
        if (frame.layout.sliced(delivery.seen)) {
            const path = concat(readPath(delivery.seen), slice ? "::Slice" : "::Object");
            let values = new IdList<Expression>();
            values.append(value);
            const inputs = tree.expressions.run(values);
            return new Assign(binding, tree.expressions.add(new Builtin(path, inputs, false)));
        }
        const object = tree.expressions.add(new Load(value, false));
        return new Assign(binding, tree.expressions.add(new Address(object, false, false)));
    }
    let args = new IdList<Expression>();
    args.append(value);
    const run = tree.expressions.run(args);
    return new Assign(binding, tree.expressions.add(new Builtin("Box::new", run, false)));
}
