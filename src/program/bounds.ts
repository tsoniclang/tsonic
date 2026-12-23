import { Id } from "../base/id.js";
import { AbsentConstant, type Constant, ScalarConstant, TextConstant } from "../core/constant.js";
import { type borrow, is, type uint32 } from "../platform/core.js";
import { Scalar } from "../types/value.js";
import type { Completed } from "../typing/bounds.js";
import { ModuleRead, type TypedExpression } from "../typing/expressions.js";
import type { Value } from "../typing/known.js";
import type { Initializers } from "./initializers.js";
import type { ProgramRows } from "./program.js";
import type { Values } from "./values.js";

export class Results implements Completed {
    private readonly group: uint32;
    private readonly requests: borrow<Initializers, requests>;
    private readonly rows: borrow<ProgramRows, rows>;
    private readonly values: borrow<Values, values>;

    constructor(requests: Initializers, rows: ProgramRows, values: Values, group: uint32) {
        this.group = group;
        this.requests = requests;
        this.rows = rows;
        this.values = values;
    }

    value(row: TypedExpression): Value {
        const form = row.meaning;
        const key = is<ModuleRead>(form) ? form.position : this.requests.position(row.node, this.group);
        if (key === null) return null;
        const position = this.values.ready.lookup(key, 0);
        if (position === null) return null;
        const result = this.rows.constants.at(new Id<Constant>(position));
        if (is<ScalarConstant>(result)) return result.value;
        if (is<TextConstant>(result)) return result.value;
        return is<AbsentConstant>(result) ? Scalar.absent() : null;
    }
}
