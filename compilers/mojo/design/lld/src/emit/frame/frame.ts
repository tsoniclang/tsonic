/** [lld]
 * Owns: The native routine, current block and named joins under construction.
 * Excludes: Shared semantics, matching proof steps or carrying a second executable representation.
 */

import { design } from "../../../design.js";
import type { BindingRef, Point } from "@core/bodies/structure";
import type { borrow, mut, owned, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";

import type { Block } from "../../tree/block.js";
import type { Statement } from "../../tree/statement.js";
import type { Home } from "./bindings.js";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";

/** [lld] One host or device activation. Each generated frame owns its output independently. */
export class Frame {
    /** [lld] Module tree, names and actual native dependencies. */
    link: mut<Link, link>;
    /** [lld] Sole source of executable nodes and event answers. */
    readonly body: borrow<SelectedBody, body>;
    /** [lld] Preselected representation in binding order. This writer state is used even when no native activation is emitted. */
    readonly storage: List<Home>;

    /** [lld] Prepared destination and source while the selected replacement entry runs. Restore on exit. */
    installPlace: ExpressionId | null;
    installValue: ExpressionId | null;
    /** [lld] Selected waiting and closing context for this native arm. */
    context: uint32;
    /** [lld] Begin an empty root block and reserve names for shared cleanup and resume joins. */
    constructor(link: mut<Link>, body: SelectedBody, storage: owned<List<Home>>) {
        design();
    }
    /** [lld] Append to the current native block without moving child effects to the parent. */
    statement(this: mut<Frame>, value: owned<Statement>): void {
        design();
    }
    /** [lld] Allocate or read the native home. Keep authored spelling and case, quoting reserved words. */
    local(this: mut<Frame>, id: BindingRef): ExpressionId {
        design();
    }
    /** [lld] Name the destination within this activation by point identity and context. */
    destination(this: mut<Frame>, point: Point, context: uint32): uint32 {
        design();
    }
    /** [lld] Seal the open native prefix at a suspension or recurrent entry. Only fresh execution and the immediately preceding selected delivery can enter it. The next prefix starts at the supplied resume label. */
    segment(this: mut<Frame>, state: ExpressionId, next: uint32): void {
        design();
    }
    /** [lld] Save the enclosing block while emitting a conditional child. */
    begin(this: mut<Frame>): void {
        design();
    }
    /** [lld] Seal the current native block and restore the enclosing block. */
    end(this: mut<Frame>): Block {
        design();
    }
}
