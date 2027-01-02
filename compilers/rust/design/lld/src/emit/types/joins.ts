/** [lld] A projected union uses a trait over all its non-absent arms in
 * Read each closed union from the selected result or its mapped binding. Do not reconstruct a union from its source arms. A removed binding contributes no application.
 * declaration order. Generate one implementation per complete tuple in the
 * shared group. The closed layout determines the payload and every injection
 * and test. Repeated arms have the same tag. A singleton stores its sole arm.
 * Keep absence outside the projection as Option. Map a present input once and
 * evaluate the subject of a compound type test once, preserving its loan.
 */
import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import type { mut } from "@platform/core";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { ArmSource } from "../values/arm.js";
import type { Forms } from "./typing.js";

export function joinedType(tree: mut<Tree>, forms: Forms, id: InstanceId, pattern: TypeId): Type | null {
    design();
}

export function joinBounds(tree: mut<Tree>, forms: Forms, id: InstanceId, rows: mut<IdList<Type>>): void {
    design();
}

export function joinTraits(tree: mut<Tree>, forms: Forms): void {
    design();
}

export function joinedArm(
    frame: mut<Frame>,
    page: Source,
    target: TypeId,
    source: TypeId,
    value: ExpressionId,
): ExpressionId | null {
    design();
}

export function joinedTest(
    frame: mut<Frame>,
    page: Source,
    type: TypeId,
    value: ExpressionId,
    tested: IdList<TypeRow>,
): ExpressionId | null {
    design();
}

/** [lld] Read, modify or move the checked arm through the implementation that selected the payload. */
export function joinedRead(
    frame: mut<Frame>,
    page: Source,
    owner: ArmSource,
    arm: TypeId,
    consume: boolean,
): ExpressionId | null {
    design();
}
