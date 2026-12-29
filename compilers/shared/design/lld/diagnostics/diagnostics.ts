/** [lld]
 * Data and work: Public collection of detail, primary location and related sites
 * Excludes: mutable analysis state
 */

import { design } from "../design.js";
import { type owned } from "../platform/core.js";
import { type List } from "../platform/list.js";
import { type Span } from "../source/span.js";
import type { Detail } from "./detail.js";
import type { Finding } from "./finding.js";
import type { Location, SourceIndex } from "./location.js";
import type { LocatedApplication, MadePlaces } from "./made.js";

export class Diagnostic {
    readonly detail: Detail;
    readonly primary: Location;
    readonly related: List<Location>;
    readonly applications: List<LocatedApplication>;

    constructor(finding: Finding, lines: SourceIndex, made: MadePlaces, requests: List<Span> | null) {
        design();
    }
}

export class Diagnostics {
    readonly rows: List<Diagnostic>;

    constructor(rows: owned<List<Diagnostic>>) {
        design();
    }
}
