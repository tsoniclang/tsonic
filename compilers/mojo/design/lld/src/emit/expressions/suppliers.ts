/** [lld]
 * Owns: The origins of a constructor call whose object takes loans from several owners.
 * Excludes: The name of a joined origin, which origins.ts writes, and the input types of the constructor.
 */
import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { mut } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld]
 * Mojo infers one origin from one input. It infers nothing from an arm or from `None`, and it joins no origins.
 * In these cases the call names them: Reader[origin_of(rows, names), MutUnsafeAnyOrigin](rows, names).
 * Each input that Mojo does not convert by itself gets this origin, without a copy. An element of a list and the
 * place behind a loan have an origin of their own, so that they need the cast. Null if Mojo infers everything.
 */
export function suppliedObject(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId | null {
    design();
}
