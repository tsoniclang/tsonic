import { type Fault, faultThrow } from "../types/domains/operators.js";
import { concat, decimal } from "./tree.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowCount } from "../platform/list.js";
import { type Location, type Tree } from "./tree.js";

export class Site implements ImplicitlyCopyable {
    readonly at: Location;
    readonly kind: Fault | null;
    readonly message: string;
    constructor(at: Location, kind: Fault | null, message: string) { this.at = at; this.kind = kind; this.message = message; }
}

export class Faults {
    sites: List<Site>;
    constructor() { this.sites = createList<Site>(); }

    register(this: mut<Faults>, at: Location, kind: Fault | null): uint32 {
        appendRow(this.sites, new Site(at, kind, kind === null ? "" : kind.text));
        return rowCount(this.sites);
    }

    literal(this: mut<Faults>, tree: mut<Tree>, at: Location, message: string): void {
        appendRow(this.sites, new Site(at, faultThrow, message));
        tree.line(at, concat(concat("note(", decimal(rowCount(this.sites))), "u);"));
    }

    note(this: mut<Faults>, tree: mut<Tree>, at: Location, fault: Fault): void {
        const id = this.register(at, fault);
        tree.line(at, concat(concat("note(", decimal(id)), "u);"));
    }
}

// Word zero is the one-based site. Only the winner writes the coordinates.
export function protocol(): string {
    return "var<private> position: vec3<u32>;\nvar<private> localPosition: vec3<u32>;\nvar<private> groupPosition: vec3<u32>;\nfn note(site:u32) {\n  loop {\n    let result = atomicCompareExchangeWeak(&faults[0], 0u, site);\n    if (result.exchanged) {\n      atomicStore(&faults[1], position.x);\n      atomicStore(&faults[2], position.y);\n      atomicStore(&faults[3], position.z);\n      break;\n    }\n    if (result.old_value != 0u) { break; }\n  }\n}";
}
