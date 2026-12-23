import type { Problems } from "../diagnostics/admission.js";
import type { Reports } from "../diagnostics/reports.js";
import { Discovery } from "../names/discovery.js";
import type { mut, uint32 } from "../platform/core.js";
import type { List } from "../platform/list.js";
import type { ProjectInput } from "./input-data.js";
import { Admitted } from "./input.js";
import { Requests, type WantedModule } from "./wanted.js";

// The stage before the check. It admits what the caller has added and goes on from there.
export class Collection {
    admitted: Admitted;
    discovery: Discovery;
    private requests: Requests;

    constructor() {
        this.admitted = new Admitted();
        this.discovery = new Discovery();
        this.requests = new Requests();
    }

    advance(this: mut<Collection>, input: mut<ProjectInput>, problems: mut<Problems>, last: boolean, reports: mut<Reports>): void {
        if (reports.stopped() || !this.admitted.admit(input, last, problems, reports)) return;
        if (input.settle()) {
            for (let position: uint32 = 0; position < this.admitted.roots.count(); position += 1) {
                this.discovery.begin(this.admitted.roots.at(position));
            }
        }
        for (let position: uint32 = 0; position < this.admitted.described.count(); position += 1) {
            this.discovery.describe(this.admitted.described.at(position));
        }
        this.discovery.advance(this.admitted.catalog, this.admitted.paths, reports);
    }

    complete(): boolean { return this.discovery.waitingCount() === 0; }

    open(this: mut<Collection>): List<WantedModule> {
        this.requests.collect(this.discovery);
        return this.requests.open(this.discovery, this.admitted.paths);
    }

    spelled(this: mut<Collection>): List<string> {
        this.requests.collect(this.discovery);
        return this.requests.spelled();
    }
}
