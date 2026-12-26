import type { Begin } from "@core/operations/build";
import { DefaultValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";

// Begin reserves the value. The following Write operations initialize fields in source order.
export function begin(row: Begin): Assign {
    return new Assign(row.result.position, new DefaultValue());
}
