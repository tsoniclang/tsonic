import type { Units } from "../base/text/units.js";
import { Location, type SourceIndex } from "../diagnostics/location.js";
import { Error, type borrow, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Syntax } from "../syntax/tree/tree.js";
import type { AmbientInput } from "./input-data.js";

// The places of findings: in a source, or in the settings of a package.
export class Places implements SourceIndex {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly ambients: borrow<List<AmbientInput>, ambients>;
    private readonly units: List<Units>;

    constructor(syntax: Syntax, ambients: List<AmbientInput>) {
        this.syntax = syntax;
        this.ambients = ambients;
        this.units = syntax.offsets();
    }

    location(span: Span): Location {
        const file = this.syntax.find(span.key());
        if (file !== null) return this.syntax.file(file).parsed.location(span, rowAt(this.units, file));
        for (let position: uint32 = 0; position < rowCount(this.ambients); position += 1) {
            if (rowAt(this.ambients, position).settings.compare(span.key()) === 0) return Location.settings(span);
        }
        throw new Error("Unreached source");
    }
}
