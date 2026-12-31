import type { List } from "@platform/list";
import { design } from "../../../design.js";
import { AppendRange, type Construct, type Initializer } from "@core/bodies/expressions";
import { type mut } from "@platform/core";
import { type Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../frame/address.js";

/** [lld] Install each already evaluated construction component exactly once. */
/** [lld] Write the selected field or element in part order. Change its occupancy at install only. */
export function installField(
    frame: mut<Frame>,
    source: Source,
    receiver: ExpressionId,
    part: Initializer<Use>,
    value: Stored,
): void {
    design();
}

/** [lld] At AppendRange.install use Event.giveTo only for its exact matching store. Prepare that suffix with the supplied remaining count and access. Keep all other copies and ends. */
export function appendRange(
    frame: mut<Frame>,
    source: Source,
    receiver: ExpressionId,
    part: AppendRange<Use>,
    value: Stored,
): void {
    design();
}

/** [lld] Reordering already evaluated values into layout order requires no extra saves if every field is a plain scalar combination without a key. */
export function independent(frame: Frame, values: List<Stored>): boolean {
    design();
}

/** [lld] A dense literal can inline its items only when completion and every installation are silent. A whole dense spread requires private input and no storage grant. Keep staged construction when an acquisition would otherwise run before an earlier item. */
export function directList(frame: Frame, source: Source, node: Construct<Use>, element: TypeId): boolean {
    design();
}

/** [lld] Permit a simple interpolation of eligible operands, a literal or a direct read with no save except for an unnamed value consumed by the literal itself. Require no explicit acquisition, observation, Literal.install or Use.convert work. Apply this also to a spread source. */
function simpleItem(frame: Frame, source: Source, use: Use): boolean {
    design();
}

/** [lld] Whether one literal can store all fields at once, in the order of the layout, after the inputs ran in source order. Only the last field may owe an end. */
export function directObject(frame: Frame, source: Source, node: Construct<Use>, type: TypeId): boolean {
    design();
}
