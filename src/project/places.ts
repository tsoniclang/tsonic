import { Location, type SourceIndex } from "../diagnostics/location.js";
import { Error, type borrow, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Syntax } from "../syntax/tree.js";
import type { AmbientInput } from "./input-data.js";

// The places of findings: in a source, or in the settings of a package.
export class Places implements SourceIndex {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly ambients: borrow<List<AmbientInput>, ambients>;

    constructor(syntax: Syntax, ambients: List<AmbientInput>) {
        this.syntax = syntax;
        this.ambients = ambients;
    }

    location(span: Span): Location {
        if (span.key().text() !== null || this.syntax.find(span.key()) !== null) return this.syntax.location(span);
        for (let position: uint32 = 0; position < rowCount(this.ambients); position += 1) {
            if (rowAt(this.ambients, position).settings.compare(span.key()) === 0) return Location.settings(span);
        }
        throw new Error("Unreached source");
    }
}
