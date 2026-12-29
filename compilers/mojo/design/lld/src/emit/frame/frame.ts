/** [lld]
 * Owns: The native routine, current block and named joins under construction.
 * Excludes: Shared semantics, matching proof steps or carrying a second executable representation.
 */

import type { Uint32Vector } from "@base/identity/uint32-vector";
import { design } from "../../../design.js";
import type { BindingRef, Point } from "@core/bodies/structure";
import type { borrow, mut, owned, uint32, ImplicitlyCopyable } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Block } from "../../tree/block.js";
import type { Statement } from "../../tree/statement.js";
import type { Home } from "./bindings.js";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import type { Id } from "@base/identity/id";
import type { PairIndex } from "@base/identity/pair-index";
import type { ConstantId } from "@core/storage/constant";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Binding } from "../../tree/binding.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import type { SourceSite } from "@program/rows/program";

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
    /** [lld] Shared prepared reference whose dereference is the active native destination. */
    installPointer: uint32 | null;
    /** [lld] Installation fills a vacant native slot after a consuming release. */
    installEmpty: boolean;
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

    /** [lld] Guard names keyed by scope and flag. */
    flags: PairIndex;

    /** [lld] Saved native operands for selected observations. */
    samples: PairIndex;

    /** [lld] Native executor supplied by the selected signature. */
    loop: ExpressionId | null;

    /** [lld] Environment input of the active closure. */
    environment: ExpressionId | null;

    /** [lld] An input initializer or a native field access requests a field at this binding position. Runtime-owned child and offer storage do not request duplicate slots. */
    fields: Uint32Vector;

    /** [lld] During the paused close, Resumption.outstanding denotes the child already consumed by the runtime close chain. */
    outstanding: BindingRef | null;

    /** [lld] Current operation span for runtime diagnostics. */
    site: SourceSite;

    /** [lld] Literal device diagnostic text when available. */
    deviceLiteral: string | null;

    /** [lld] Native bounds predicate for the selected place. */
    valid: ExpressionId | null;

    /** [lld] Prepared callable of the current invocation. */
    prepared: ExpressionId | null;

    /** [lld] Error value bound by the active exception handler. */
    failure: ExpressionId | null;

    /** [lld] Allocate a unique output name once per binding. */
    name(this: mut<Frame>, id: BindingRef): Id<Binding> {
        design();
    }

    /** [lld] Associate the selected binding with an existing native operand. */
    bind(this: mut<Frame>, id: BindingRef, value: ExpressionId): void {
        design();
    }

    /** [lld] Address local or activation storage according to the selected home. */
    home(this: mut<Frame>, id: BindingRef): ExpressionId {
        design();
    }

    /** [lld] Evaluate once at this point, preserving a loan when requested. */
    temporary(this: mut<Frame>, value: ExpressionId, loan: boolean): ExpressionId {
        design();
    }

    /** [lld] Give an addressable constant a stable home. */
    constantPlace(this: mut<Frame>, id: ConstantId, type: Id<Type>, value: ExpressionId): ExpressionId {
        design();
    }
}

/** [lld] Spell the positional field of a native aggregate. */
export function fieldName(position: uint32): string {
    design();
}

/** [lld] Native carrier for the selected passing mode. */
class Held implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Held): boolean {
        design();
    }
}

export type { Held };

/** [lld] Direct value or projected register address. */
export const heldValue = new Held("value");

/** [lld] Immutable native loan. */
export const heldRead = new Held("read");

/** [lld] Mutable native loan. */
export const heldChange = new Held("change");

/** [lld] Identify native literals without evaluating them. */
export function literal(tree: Tree, value: ExpressionId): boolean {
    design();
}

/** [lld] Supply type context before Optional conversion of an untyped literal or static text. */
export function bare(link: Link, value: ExpressionId): boolean {
    design();
}

/** [lld] Choose the native carrier from mode, layout and device register form. */
export function heldAs(link: Link, type: TypeId, content: PassingMode): Held {
    design();
}

/** [lld] Form the required carrier and reuse an existing pointer of the same mode. */
export function holding(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    design();
}
