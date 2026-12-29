import { IdList } from "@base/identity/list";
import { Error } from "@platform/core";
import { kindSlice } from "@types/domains/domains";
import { Address, Builtin, type Expression, Load } from "../../tree/expression.js";
import { readPath } from "../../layout/view.js";
import { concat } from "../../platform/format.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Use } from "@program/targets/control/events";
import type { Cast } from "@core/bodies/expressions";

export function view(frame: mut<Frame>, row: Cast<Use>, value: ExpressionId): ExpressionId {
    const key = row.delivery;
    if (key === null) throw new Error("Missing Rust interface delivery");
    const delivery = frame.link.program.delivery(key);
    const slice = frame.link.program.types.kind(delivery.concrete).same(kindSlice);
    if (!row.value.mode.owned() && !frame.link.layout.sliced(delivery.seen)) {
        const object = frame.expression(new Load(value, false));
        return frame.expression(new Address(object, false, false));
    }
    const path = row.value.mode.owned() ? "Box::new" : concat(readPath(delivery.seen), slice ? "::Slice" : "::Object");
    let values = new IdList<Expression>();
    values.append(value);
    return frame.expression(new Builtin(path, frame.link.tree.expressions.run(values), false));
}
