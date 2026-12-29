import type { Binding as Native } from "../../tree/binding.js";
import type { Id } from "@base/identity/id";
import { design } from "../../../design.js";
import type { FunctionValue } from "@core/bodies/expressions";
import type { mut } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody, Binding, Forward } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../frame/address.js";

/** [lld] Keep only the selected captures, with one native environment for each activation. */
/** [lld] Use Forward.number for a bound helper. For an ordinary function value, check host demand with Facts.index.body or Facts.index.external before any host lookup. Preserve the evaluated captures and return null for a device-only value. For a lexical closure reserveFunction and requestClosure with the evaluated native captures. Otherwise use the selected binding. Preserve the selected environment end when ownership requires it. */
export function closure(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    captures: List<Stored>,
    forward: Forward | null,
): ExpressionId {
    design();
}

/** [lld] Use the same typed cell decision as other homes for an owned capture. Otherwise use an owned snapshot or a private mutable binding. Preserve each borrowed base and key. */
function home(frame: mut<Frame>, source: Source, binding: Binding, value: Stored): Stored {
    design();
}

/** [lld] For a closure with an owned end always return its release action. Collect the owned visible end actions in reverse signature order. Keep the existing work list for recursive groups and take the selected executor at release. */
function endAction(
    frame: mut<Frame>,
    source: Source,
    body: SelectedBody,
    captures: List<Stored>,
    pending: Id<Native> | null,
): ExpressionId {
    design();
}

/** [lld] Install release or the recursive step on this closure. A pending right gates the step and is cleared at actual entry to a consuming body. */
function attach(frame: mut<Frame>, action: ExpressionId, grouped: boolean, fn: ExpressionId): ExpressionId {
    design();
}

/** [lld] Whether this closure has a visible end before it ever runs. Inspect the selected signature once, without opening any statement. */
function owns(source: Source, body: SelectedBody): boolean {
    design();
}
