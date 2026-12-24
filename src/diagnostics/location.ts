import { Error, is, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { Position, type LineLookup } from "../source/position.js";
import type { UnitSource } from "../source/project.js";
import type { Span } from "../source/span.js";

export interface SourceIndex {
    location(span: Span): Location;
}

// A span with everything that is needed to show it. A place in the settings of a package has no line.
export class Location implements ImplicitlyCopyable {
    readonly path: string;
    readonly span: Span;
    readonly line: uint32 | null;
    readonly column: uint32 | null;

    constructor(path: string, span: Span, line: uint32 | null, column: uint32 | null) {
        this.path = path;
        this.span = span;
        this.line = line;
        this.column = column;
    }

    static source(span: Span, unit: UnitSource, point: LineLookup): Location {
        if (!is<Position>(point) || span.key().compare(unit.key()) !== 0 || !span.within(unit.text().length)) {
            throw new Error("Location outside scanned text");
        }
        return new Location(unit.diagnosticPath(), span, point.line, point.column);
    }

    static settings(span: Span): Location { return new Location(span.key().module, span, null, null); }
}
