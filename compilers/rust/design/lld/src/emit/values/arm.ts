/** [lld]
 * Owns: Projection and packing of Rust enum payloads.
 * Choose the first legal shared arm name for a single immediate pattern.
 * Supply the selected type names when requesting arm names, including record aliases and intrinsic scalars.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { SharedField } from "@core/bodies/expressions";
import type { Forms } from "../types/typing.js";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

/** [lld] Use the selected layout and Rust variant spelling. */
export function armPath(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, loan: boolean): string {
    design();
}

/** [lld] Construct a payload or niche without copying the value. A new box of a class that stands for an interface names the payload type, because a held Some does not take it from its later use. */
export function pack(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, value: Id<Expression>): Id<Expression> {
    design();
}

/** [lld] The struct whose pattern can name this field, with its name recorded as used. Null for a wrapped packed field and for a
 * native struct. Called where a field below an arm is built, here and in values/storage. */
export function patternPath(tree: mut<Tree>, forms: Forms, type: TypeId, position: uint32): string | null {
    design();
}

/** [lld] The object is an arm of a union that is read in place, or a field below one. */
export function belowArm(tree: Tree, object: Id<Expression>): boolean {
    design();
}

/** [lld] Project each named member under its own native pattern. */
export function common(tree: mut<Tree>, forms: Forms, owner: ArmSource, step: SharedField): Id<Expression> | null {
    design();
}

/** [lld] Carry the native owner, type and projection mode for a union component. */
export class ArmSource implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: Id<Expression>;
    readonly loan: boolean;
    readonly write: boolean;
    constructor(type: TypeId, value: Id<Expression>, loan: boolean, write: boolean) {
        design();
    }
}

/** [lld] Move or lend only the selected payload, preserving the loan interval. */
export function selectArm(tree: mut<Tree>, forms: Forms, owner: ArmSource, arm: TypeId): Id<Expression> | null {
    design();
}

/** [lld] Render the short-lived binder for this arm from the selected type. */
export function armWord(forms: Forms, union: TypeId, arm: TypeId): string {
    design();
}
