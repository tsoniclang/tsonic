import type { Source } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { Error } from "@platform/core";
import { kindSlice } from "@types/domains/domains";
import { Address, Builtin, type Expression } from "../../tree/expression.js";
import { readPath } from "../../layout/view.js";
import { concat } from "../../platform/format.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Use } from "@program/targets/control/events";
import type { Cast } from "@core/bodies/expressions";

export function view(frame: mut<Frame>, page: Source, row: Cast<Use>, value: ExpressionId): ExpressionId {
    const key = row.delivery;
    if (key === null) {
        throw new Error("Missing Rust interface delivery");
    }
    const delivery = page.program.delivery(key);
    const slice = page.program.types.kind(delivery.concrete).same(kindSlice);
    if (!row.value.mode.owned() && !page.layout.sliced(delivery.seen)) {
        return frame.tree.isReference(value) ? value : frame.expression(new Address(value, false, true));
    }
    const path = row.value.mode.owned() ? "Box::new" : concat(readPath(delivery.seen), slice ? "::Slice" : "::Object");
    let values = new IdList<Expression>();
    values.append(value);
    const call = new Builtin(path, frame.tree.expressions.run(values), false);
    return frame.expression(call);
}
