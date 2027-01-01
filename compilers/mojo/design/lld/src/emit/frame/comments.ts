/** [lld] Transfer blankBefore independently of the number of source comments. */
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import type { CommentGroup } from "@program/rows/comments";
import type { Comments } from "../../tree/comments.js";

/** [lld] Preserve each line in order, leading lines on the first native row and trailing lines on the last. Both ends coincide for a single declaration. */
export function attach<Row>(target: mut<Comments<Row>>, source: CommentGroup, first: Id<Row>, last: Id<Row>): void {
    design();
}
