/** [lld]
 * Data and work: Parsed file and its placement with node and name bases
 * Excludes: resolution
 */

import { design } from "../../design.js";
import type { Item } from "../../source/items.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Units } from "../../base/text/units.js";
import { Location } from "../../diagnostics/location.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { SourceCursor } from "../../source/cursor.js";
import type { Lines } from "../../source/position.js";
import type { UnitSource } from "../../source/project.js";
import type { Span } from "../../source/span.js";
import type { FileTree } from "./file-tree.js";
import type { NameId, NodeId } from "../nodes/node.js";

export class ParsedFile {
    rows: FileTree;

    constructor(rows: owned<FileTree>, cursor: owned<SourceCursor>) {
        design();
    }

    rememberSystem(
        this: mut<ParsedFile>,
        declaration: uint32,
        marker: uint32,
        linux: boolean,
        item: owned<Item>,
    ): void {
        design();
    }

    readSystem(declaration: uint32, marker: uint32, item: mut<Item>): boolean {
        design();
    }

    pathCount(): uint32 {
        design();
    }

    pathSpan(position: uint32): Span {
        design();
    }

    pathText(position: uint32): string {
        design();
    }

    admit(this: mut<ParsedFile>, word: string): uint32 {
        design();
    }

    unit(): borrow<UnitSource> {
        design();
    }
    count(): uint32 {
        design();
    }
    complete(): boolean {
        design();
    }
    location(span: Span, units: Units): Location {
        design();
    }

    outsideLines(units: Units): Lines {
        design();
    }
}

export class Scope {
    readonly home: uint32;
    readonly words: Uint32Vector;

    constructor(home: uint32, words: owned<Uint32Vector>) {
        design();
    }
}

export class SyntaxFile {
    readonly parsed: ParsedFile;
    readonly position: uint32;
    readonly start: uint32;
    readonly nameBase: uint32;

    constructor(
        parsed: owned<ParsedFile>,
        position: uint32,
        start: uint32,
        nameBase: uint32,
        scope: owned<Scope | null>,
    ) {
        design();
    }

    home(): uint32 {
        design();
    }

    nameOf(word: uint32): NameId {
        design();
    }

    root(): NodeId {
        design();
    }
    end(): uint32 {
        design();
    }

    findName(text: string): NameId | null {
        design();
    }
}
