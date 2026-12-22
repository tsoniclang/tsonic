import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import { is, Error, type uint32 } from "../platform/core.js";
import type { ModuleKey, UnitSource } from "../source/project.js";
import { Position, type LineLookup } from "../source/position.js";
import { readSpan, type Span } from "../source/span.js";

export interface SourceIndex {
    location(span: Span): Location;
}

class LocationFields {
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

export class Location {
    private readonly slot: PrivateRecord<LocationFields>;

    constructor(span: Span, unit: UnitSource, point: LineLookup) {
        this.slot = storeRecord("Location", new LocationFields(span, unit, point));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    key(): ModuleKey { return readRecord(this, this.slot, "Location").span.key(); }
    diagnosticPath(): string { return readRecord(this, this.slot, "Location").path; }
    span(): Span { return readSpan(readRecord(this, this.slot, "Location").span); }
    line(): uint32 { return readRecord(this, this.slot, "Location").line; }
    column(): uint32 { return readRecord(this, this.slot, "Location").column; }
}
