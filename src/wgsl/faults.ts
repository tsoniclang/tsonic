import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowCount } from "../platform/list.js";
import { type Location, type Tree } from "./tree.js";

export class Site implements ImplicitlyCopyable {
    readonly at: Location;
    readonly message: string;
    constructor(at: Location, message: string) { this.at = at; this.message = message; }
}

export class Faults {
    sites: List<Site>;
    constructor() { this.sites = createList<Site>(); }

    register(this: mut<Faults>, at: Location, message: string): uint32 {
        appendRow(this.sites, new Site(at, message));
        return rowCount(this.sites);
    }

    note(this: mut<Faults>, tree: mut<Tree>, at: Location, message: string): void {
        const id = this.register(at, message);
        tree.line(at, `note(${id}u);`);
    }
}

// Word zero is the one-based site. Only the winner writes the coordinates.
export function protocol(): string {
    return `var<private> position: vec3<u32>;
var<private> localPosition: vec3<u32>;
var<private> groupPosition: vec3<u32>;
fn note(site:u32) {
  loop {
    let result = atomicCompareExchangeWeak(&faults[0], 0u, site);
    if (result.exchanged) {
      atomicStore(&faults[1], position.x);
      atomicStore(&faults[2], position.y);
      atomicStore(&faults[3], position.z);
      break;
    }
    if (result.old_value != 0u) { break; }
  }
}`;
}
