import { Extent, type Units } from "../base/text/units.js";
import { type owned, Error, is, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { Position, type LineLookup } from "../source/position.js";
import type { UnitSource } from "../source/project.js";
import type { Span } from "../source/span.js";

export interface SourceIndex {
    location(span: Span): Location;
}

// A place in a text of `code`, with offsets for the caller.
export class TextPlace implements ImplicitlyCopyable {
    readonly text: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(text: owned<string>, extent: Extent) {
        this.text = text;
        this.start = extent.start;
        this.end = extent.end;
    }
}

// A span with everything that is needed to show it. A place in the settings of a package has no line.
export class Location implements ImplicitlyCopyable {
    readonly path: string;
    readonly span: Span;
    // The same place for the caller.
    readonly extent: Extent;
    readonly point: Position | null;
    // Null if the place itself is meant. The span is the place of the `code` otherwise.
    readonly inside: TextPlace | null;

    private constructor(
        path: owned<string>,
        span: Span,
        extent: Extent,
        point: Position | null,
        inside: TextPlace | null,
    ) {
        this.path = path;
        this.span = span;
        this.extent = extent;
        this.point = point;
        this.inside = inside;
    }

    within(inside: TextPlace): Location {
        return new Location(this.path, this.span, this.extent, this.point, inside);
    }

    static source(span: Span, unit: UnitSource, units: Units, point: LineLookup): Location {
        if (!is<Position>(point) || span.key().compare(unit.key()) !== 0 || !span.within(unit.text().length)) {
            throw new Error("Location outside scanned text");
        }
        const extent = units.extent(span.start(), span.end());
        const column = extent.start - units.outside(span.start() - point.column);
        return new Location(unit.diagnosticPath(), span, extent, new Position(point.line, column), null);
    }

    // The caller has given this place, and the compiler does not have the text.
    static settings(span: Span): Location {
        return new Location(span.key().module, span, new Extent(span.start(), span.end()), null, null);
    }
}
