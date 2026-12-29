/** [lld]
 * Owns: The native routine, current block and named joins under construction.
 * Excludes: Shared semantics, matching proof steps or carrying a second executable representation.
 */

import { design } from "../../../design.js";
import { type Traversal } from "../../tree/statement.js";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { PairIndex } from "@base/identity/pair-index";

import { Binding } from "../../tree/binding.js";
import type { Type } from "../../tree/type.js";
import type { Guard } from "@program/targets/control/events";
import type { BindingRef, Point } from "@core/bodies/structure";
import type { mut, owned, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";

import type { Block } from "../../tree/block.js";
import type { Statement } from "../../tree/statement.js";
import type { Home } from "./bindings.js";
import type { Tree } from "../../tree/tree.js";
import { Id } from "@base/identity/id";
import type { Expression } from "../../tree/expression.js";

/** [lld] A native expression in this Rust tree. */
export type ExpressionId = Id<Expression>;

/** [lld] Writer state for one Rust routine, independent of the runtime frame choice. */
export class Frame {
    /** [lld] Output tree of the selected module. */
    tree: mut<Tree, tree>;
    /** [lld] Stamp of the selected binding table. */
    readonly owner: uint32;
    /** [lld] Preselected representation in binding order. This writer state is used even when no native activation is emitted. */
    readonly storage: List<Home>;
    /** [lld] Selected waiting and closing context for this native arm. */
    context: uint32;
    /** [lld] Residual block for a failed end at the current action. */
    selectedFailure: Block | null;
    /** [lld] Record the latest failure until all ordered ends have run. */
    rememberFailure: boolean;
    /** [lld] Prepared right side held until Install. */
    replacement: ExpressionId | null;
    /** [lld] Prepared target held until Install. */
    replacementPlace: ExpressionId | null;
    /** [lld] Stack of guard snapshots by entry and native binding. */
    sample: PairIndex;
    /** [lld] Native continuations of protected statements. */
    routes: IdList<Statement>;
    /** [lld] Finalizer that owns each continuation. */
    routeLabels: Uint32Vector;
    /** [lld] Finalizers receiving a value on at least one selected pending departure. */
    carrying: PairIndex;
    /** [lld] Immediate loop for unlabelled transfers. */
    currentLoop: uint32;
    /** [lld] Pending result computed before any end runs. */
    result: ExpressionId | null;
    /** [lld] Receiver for the selected capture environment. */
    environment: Id<Binding> | null;
    /** [lld] Current producer for a request loop. */
    cursor: Id<Binding> | null;
    /** [lld] Current native iterator selected by delivery stability. */
    iterator: Traversal | null;
    /** [lld] Close destination for a pending suspension. */
    closing: Block | null;
    /** [lld] An awaited child consumed by wait. Its closed delivery carries its release result. */
    outstanding: BindingRef | null;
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

    /** [lld] Begin an empty root block and reserve names for shared cleanup and resume joins. */
    constructor(tree: mut<Tree>, body: SelectedBody, storage: owned<List<Home>>) {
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
}
