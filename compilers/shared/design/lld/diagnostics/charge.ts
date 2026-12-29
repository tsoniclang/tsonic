/** [lld]
 * Data and work: Inventory, decode, source or evaluation site with its request chain
 * Excludes: rendering
 */

import { design } from "../design.js";
import type { Extent } from "../base/text/units.js";
import { type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { Operation } from "../platform/vocabulary.js";
import type { Extents } from "../source/catalog.js";
import type { ModuleKey } from "../source/project.js";
import type { Span } from "../source/span.js";
import type { Activity } from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import type { TextPlace } from "./location.js";
import type { MadePlaces } from "./made.js";

class Inventory {
    readonly operation: Operation;
    constructor() {
        design();
    }
}

class Decode {
    readonly key: ModuleKey;
    constructor(key: ModuleKey) {
        design();
    }
}

class Site implements ImplicitlyCopyable {
    readonly span: Span;
    readonly inside: TextPlace | null;
    readonly extent: Extent | null;

    constructor(span: Span, inside: TextPlace | null, extent: Extent | null) {
        design();
    }
}

class SourceEvent {
    readonly site: Site;
    readonly operation: Operation;

    constructor(site: Site, operation: Operation) {
        design();
    }
}

class RequestChain {
    readonly operation: Operation;
    readonly site: Site;
    readonly requests: List<Site>;
    readonly depth: uint32;

    constructor(operation: Operation, site: Site, requests: owned<List<Site>>, depth: uint32) {
        design();
    }

    at(position: uint32): Site {
        design();
    }
}

type Event = Inventory | Decode | SourceEvent | RequestChain;

export class Charge {
    private constructor(event: owned<Event>) {
        design();
    }

    static inventory(): Charge {
        design();
    }
    static decode(key: ModuleKey): Charge {
        design();
    }

    static diagnostic(code: DiagnosticCode, span: Span): Charge {
        design();
    }

    static at(span: Span, operation: Activity): Charge {
        design();
    }

    static evaluation(span: Span, requests: List<Span>, depth: uint32): Charge {
        design();
    }

    static chain(operation: Operation, span: Span, requests: List<Span>, depth: uint32): Charge {
        design();
    }

    depth(): uint32 {
        design();
    }
    operation(): Operation {
        design();
    }

    shown(place: Span | null, made: MadePlaces, places: Extents): Charge {
        design();
    }

    key(position: uint32): ModuleKey | null {
        design();
    }

    extent(position: uint32): Extent | null {
        design();
    }

    inside(position: uint32): TextPlace | null {
        design();
    }
}
