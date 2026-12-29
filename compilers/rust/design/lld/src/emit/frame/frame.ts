/** [lld]
 * Owns: The native routine, current block and named joins under construction.
 * Excludes: Shared semantics, matching proof steps or carrying a second executable representation.
 */

import { design } from "../../../design.js";
import type { Binding } from "../../tree/binding.js";
import type { Type } from "../../tree/type.js";
import type { Guard } from "@program/targets/control/events";
import type { BindingRef, Point } from "@core/bodies/structure";
import type { borrow, mut, owned, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Block } from "../../tree/block.js";
import type { Statement } from "../../tree/statement.js";
import type { Home } from "./bindings.js";
import type { Link } from "./link.js";
import type { Id } from "@base/identity/id";
import type { Expression } from "../../tree/expression.js";

/** [lld] A native expression in this Rust tree. */
export type ExpressionId = Id<Expression>;

/** [lld] Writer state for one Rust routine, independent of the runtime frame choice. */
export class Frame {
    /** [lld] Module tree, names and actual native dependencies. */
    link: mut<Link, link>;
    /** [lld] Sole source of executable nodes and event answers. */
    readonly body: borrow<SelectedBody, body>;
    /** [lld] Preselected representation in binding order. This writer state is used even when no native activation is emitted. */
    readonly storage: List<Home>;
    /** [lld] Sole projection, including local replacement entries. */
    readonly cleanup: Cleanup;
    /** [lld] Selected waiting and closing context for this native arm. */
    context: uint32;
    /** [lld] Contiguous native names and unsealed output, partitioned by lexical block. */
    readonly first: uint32;
    /** [lld] Native local identifier for a stamped binding. */
    name(id: BindingRef): Id<Binding> {
        design();
    }
    /** [lld] Append a typed Rust expression. */
    expression(this: mut<Frame>, value: Expression): ExpressionId {
        design();
    }
    /** [lld] One boolean home per projected guard. */
    flag(this: mut<Frame>, guard: Guard): Id<Binding> {
        design();
    }
    /** [lld] Read the chosen type of a present binding. */
    type(id: BindingRef): Type {
        design();
    }
    /** [lld] Name a separately initialized receiver member. */
    part(this: mut<Frame>, id: BindingRef, index: uint32): Id<Binding> {
        design();
    }
    /** [lld] Reserve a native temporary. */
    fresh(this: mut<Frame>): Id<Binding> {
        design();
    }
    /** [lld] Stable name for a handler without a source variable. */
    handler(this: mut<Frame>, index: uint32): Id<Binding> {
        design();
    }
    /** [lld] Begin an empty root block and reserve names for shared cleanup and resume joins. */
    constructor(link: mut<Link>, body: SelectedBody, storage: owned<List<Home>>, cleanup: owned<Cleanup>) {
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
    /** [lld] Save the enclosing block while emitting a conditional child. */
    begin(this: mut<Frame>): void {
        design();
    }
    /** [lld] Seal the current native block and restore the enclosing block. */
    end(this: mut<Frame>): Block {
        design();
    }
}
