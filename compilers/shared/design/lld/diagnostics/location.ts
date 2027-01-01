/** [lld]
 * Data and work: `SourceIndex` resolves a span to path, line and column, and to the offsets for the caller
 * Excludes: owning a tree
 */

import { design } from "../design.js";
import { Extent, type Units } from "../base/text/units.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { Position, type LineLookup } from "../source/position.js";
import type { UnitSource } from "../source/project.js";
import type { Span } from "../source/span.js";

export interface SourceIndex {
    location(span: Span): Location;
}

export class TextPlace implements ImplicitlyCopyable {
    readonly text: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(text: owned<string>, extent: Extent) {
        design();
    }
}

export class Location implements ImplicitlyCopyable {
    readonly path: string;
    readonly span: Span;
    readonly extent: Extent;
    readonly point: Position | null;
    readonly inside: TextPlace | null;

    private constructor(
        path: owned<string>,
        span: Span,
        extent: Extent,
        point: Position | null,
        inside: TextPlace | null,
    ) {
        design();
    }

    within(inside: TextPlace): Location {
        design();
    }

    static source(span: Span, unit: UnitSource, units: Units, point: LineLookup): Location {
        design();
    }

    static settings(span: Span): Location {
        design();
    }
}
