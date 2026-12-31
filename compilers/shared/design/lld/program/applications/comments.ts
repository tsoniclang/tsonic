/** [lld]
 * Owns: Attaching authored comments to the constructs a writer receives
 * Excludes: Rendering, generated sources and tool directives
 * Walk original files in source order including files without comments.
 * At each statement look for two line boundaries separated by spaces or
 * tabs before its first leading comment, otherwise before the statement.
 * Treat CRLF as one boundary. Do not scan through non-whitespace. An
 * ordinary comment on the line of a completed sibling follows it. Bind
 * documentation and other leading comments to the next construct within
 * the same enclosing construct. At the end of a scope use its last child
 * or the enclosing construct. Do not let an inner comment cross a closing
 * brace. A file without a writable construct has no attachment.
 * Remove delimiters, block margins and empty framing lines. Keep internal
 * line breaks and indentation, treating CRLF as one break. Mark triple
 * slash and double-star documentation. Omit tool pragmas and source maps.
 */

import { design } from "../../design.js";
import type { Table } from "../../base/identity/table.js";
import type { mut } from "../../platform/core.js";
import type { Node } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Site } from "../rows/boundary.js";
import type { Comments } from "../rows/comments.js";

export function publishComments(syntax: Syntax, locations: Table<Node, Site>, comments: mut<Comments>): void {
    design();
}
