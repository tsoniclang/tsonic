import type { Id } from "@base/identity/id";
import type { mut, uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { SourceComment } from "@program/rows/comments";
import type { Comments } from "../../tree/comments.js";

export function attach<Row>(
    target: mut<Comments<Row>>,
    source: List<SourceComment>,
    first: Id<Row>,
    last: Id<Row>,
): void {
    for (let i: uint32 = 0; i < rowCount(source); i += 1) {
        const comment = rowAt(source, i);
        const owner = comment.trailing ? last : first;
        for (let j: uint32 = 0; j < rowCount(comment.lines); j += 1) {
            target.add(owner, comment.trailing, rowAt(comment.lines, j));
        }
    }
}
