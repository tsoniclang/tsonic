import { Error, is, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { Position, type LineLookup } from "../source/position.js";
import type { UnitSource } from "../source/project.js";
import type { Span } from "../source/span.js";

export interface SourceIndex {
    location(span: Span): Location;
}

// A span with everything that is needed to show it.
export class Location implements ImplicitlyCopyable {
    readonly path: string;
    readonly span: Span;
    readonly line: uint32;
    readonly column: uint32;

    constructor(span: Span, unit: UnitSource, point: LineLookup) {
        if (!is<Position>(point) || span.key().compare(unit.key()) !== 0 || !span.within(unit.text().length)) {
            throw new Error("Location outside scanned text");
        }
        this.path = unit.diagnosticPath();
        this.span = span;
        this.line = point.line;
        this.column = point.column;
    }
}
