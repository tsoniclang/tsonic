import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Evaluate } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { BindingRef } from "@core/bodies/structure";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";

export function followed(tree: Tree, value: ExpressionId): boolean {
    design();
}

/** [lld] Whether Mojo can move the content out of the place with `^`: a followed place that is not behind a `ref`. */
export function movable(tree: Tree, value: ExpressionId): boolean {
    design();
}

export function still(program: Program, type: TypeId): boolean {
    design();
}

export function movedOut(link: mut<Link>, type: TypeId, place: ExpressionId): ExpressionId {
    design();
}

/** [lld] `ended(entries^)` before `rows^`, for every local that still holds a loan of the owner. Nothing in a body without an erased origin. See part 3 §3. */
export function endHolders(frame: mut<Frame>, owner: BindingRef): void {
    design();
}

export function emptiedRecord(link: mut<Link>, type: TypeId, place: ExpressionId): Evaluate {
    design();
}

export function onward(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}
