import type { Units } from "../base/text/units.js";
import { Location, type SourceIndex } from "../diagnostics/location.js";
import { Error, type borrow, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Syntax } from "../syntax/tree/tree.js";
import type { ProjectInput } from "./input-data.js";

// The places of findings: in a source, or in the settings of a package.
export class Places implements SourceIndex {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly input: borrow<ProjectInput, input>;
    private readonly units: List<Units>;

    constructor(syntax: Syntax, input: ProjectInput) {
        this.syntax = syntax;
        this.input = input;
        this.units = syntax.offsets();
    }

    location(span: Span): Location {
        const file = this.syntax.find(span.key());
        if (file !== null) {
            return this.syntax.file(file).parsed.location(span, rowAt(this.units, file));
        }
        for (let position: uint32 = 0; position < rowCount(this.input.ambients); position += 1) {
            if (rowAt(this.input.ambients, position).settings.compare(span.key()) === 0) {
                return Location.settings(span);
            }
        }
        for (let position: uint32 = 0; position < rowCount(this.input.slashes); position += 1) {
            if (rowAt(this.input.slashes, position).settings.compare(span.key()) === 0) {
                return Location.settings(span);
            }
        }
        throw new Error("Unreached source");
    }
}
