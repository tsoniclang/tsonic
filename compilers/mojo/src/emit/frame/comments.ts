import type { Id } from "@base/identity/id";
import type { mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { CommentGroup } from "@program/rows/comments";
import type { Comments } from "../../tree/comments.js";

export function attach<Row>(target: mut<Comments<Row>>, source: CommentGroup, first: Id<Row>, last: Id<Row>): void {
    if (source.blankBefore) {
        target.separate(first);
    }
    for (let i: uint32 = 0; i < rowCount(source.items); i += 1) {
        const comment = rowAt(source.items, i);
        const owner = comment.trailing ? last : first;
        for (let j: uint32 = 0; j < rowCount(comment.lines); j += 1) {
            target.add(owner, comment.trailing, rowAt(comment.lines, j));
        }
    }
}
