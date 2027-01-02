/** [lld] Lower a computed operand to one typed associated constant on the unit receiver.
 * Name its trait by the published expression. Its arguments are exactly the free binders
 * in shared order, including const arguments with their native domains. The same applied
 * trait qualifies the expression and constrains its generic definition. For each distinct
 * reached argument tuple write one closed answer, including the empty tuple. Exclusions
 * supply no value. Never substitute a particular application into the generic body.
 */
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import type { mut } from "@platform/core";
import type { Computed } from "@program/targets/control/events";
import type { Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import type { Source } from "../frame/source.js";
import type { Forms } from "./typing.js";

export function evaluationTraits(tree: mut<Tree>, forms: Forms): boolean {
    design();
}

export function evaluationBounds(tree: mut<Tree>, page: Source, id: InstanceId, rows: mut<IdList<Type>>): void {
    design();
}

export function evaluated(tree: mut<Tree>, page: Source, value: Computed): Id<Expression> {
    design();
}
