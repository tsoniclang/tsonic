/** [lld] Keep only the selected captures, with one native environment for each activation. */
import { design } from "../../../design.js";
import type { FunctionValue } from "@core/bodies/expressions";
import type { mut } from "@platform/core";
import type { List } from "@platform/list";
import type { Forward } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../values/place.js";

/** [lld] Use Forward.number for a bound helper. For a lexical closure reserveFunction and requestClosure with the evaluated native captures. Otherwise use the selected binding. Preserve the selected environment end when ownership requires it. */
export function closure(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    captures: List<Stored>,
    forward: Forward | null,
): ExpressionId {
    design();
}
