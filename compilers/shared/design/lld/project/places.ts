/** [lld]
 * Owns: the place of a finding, in a source or in the settings of a package
 * Excludes: the text of the settings
 */

import { design } from "../design.js";
import { Location, type SourceIndex } from "../diagnostics/location.js";
import type { Span } from "../source/span.js";
import type { Syntax } from "../syntax/tree/tree.js";
import type { ProjectInput } from "./input-data.js";

export class Places implements SourceIndex {
    constructor(syntax: Syntax, input: ProjectInput) {
        design();
    }

    location(span: Span): Location {
        design();
    }
}
