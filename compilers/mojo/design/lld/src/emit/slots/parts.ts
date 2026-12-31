/** [lld]
 * Owns: Taking an owned record or object apart into all its fields.
 * Excludes: Arrays, lists and values that keep their fields.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { IdList } from "@base/identity/list";
import type { TypeId } from "@types/rows/type-rows";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

/** [lld] The name of the method that gives up every field at once, or null for a type without one. Device code has none. */
function consuming(frame: Frame, type: TypeId): string | null {
    design();
}

/** [lld] The values of all fields in layout order. `object` names the owner. If the struct has the consuming method, call it once, bind its result or its tuple, and give each field out of its new name. Otherwise move each field that is not plain out of its place in the object and read the others. A field that holds a loan is read. */
export function ownedParts(frame: mut<Frame>, type: TypeId, object: ExpressionId): IdList<Expression> {
    design();
}

/** [lld] Call after the last field has its new owner. Forget the empty object if fields were moved out of their places or the type has a planned release. Nothing follows the consuming method, and nothing remains of a record with plain fields only. */
export function leaveParts(frame: mut<Frame>, type: TypeId, object: ExpressionId): void {
    design();
}
