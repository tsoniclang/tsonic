/** [lld]
 * Data and work: File-local columns of the nodes, keyed production table, path offsets and spellings
 * Excludes: assigning global ids
 */

import type { Lexeme } from "../tokens/scan.js";
import type { List } from "../../platform/list.js";
import { design } from "../../design.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { UnitSource } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { type Production } from "../nodes/production.js";

export class FileTree {
    /** [lld] Transfer the scanner's comment spans at the end of parsing. Synthetic trees have none. */
    comments: List<Span> | null;
    lexemes: List<Lexeme> | null;
    readonly source: UnitSource;
    readonly complete: boolean;
    offsets: Uint32Vector;
    paths: Uint32Vector;
    words: TextIndex;

    constructor(source: owned<UnitSource>, complete: boolean, width: uint32, items: uint32) {
        design();
    }

    append(this: mut<FileTree>, span: Span, width: uint32, first: uint32, production: Production): void {
        design();
    }

    count(): uint32 {
        design();
    }
    width(index: uint32): uint32 {
        design();
    }
    childCount(index: uint32): uint32 {
        design();
    }
    span(index: uint32): Span {
        design();
    }

    child(index: uint32, slot: uint32): uint32 {
        design();
    }

    select(this: mut<FileTree>, index: uint32, child: uint32 | null, data: Production): void {
        design();
    }

    // Remove the marked fields from the contract and from linear visits. Preserve node numbers and spans.
    omitFields(this: mut<FileTree>, index: uint32, omitted: Uint32Vector): void {
        design();
    }

    production(index: uint32): Production {
        design();
    }

    /** [lld] Lend the text from the production in the table, preserving the file as its origin. */
    text(index: uint32): borrow<string, this> {
        design();
    }
}
