import { SlashSetting } from "../names/bindings/ambient.js";
import type { Problems } from "../diagnostics/admission.js";
import { InputIssue } from "../diagnostics/input.js";
import type { Reports } from "../diagnostics/reports.js";
import { Discovery } from "../names/modules/discovery.js";
import type { mut, uint32 } from "../platform/core.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import { Span } from "../source/span.js";
import type { ProjectInput } from "./input-data.js";
import { Admitted } from "./input.js";
import { selectSystem } from "./system.js";
import { Requests, type WantedModule } from "./wanted.js";

// The stage before the check. It admits what the caller has added and goes on from there.
export class Collection {
    admitted: Admitted;
    discovery: Discovery;
    private requests: Requests;
    private ambients: uint32;
    private selected: boolean;

    constructor() {
        this.admitted = new Admitted();
        this.discovery = new Discovery();
        this.requests = new Requests();
        this.ambients = 0;
        this.selected = false;
    }

    advance(
        this: mut<Collection>,
        input: mut<ProjectInput>,
        problems: mut<Problems>,
        last: boolean,
        reports: mut<Reports>,
    ): void {
        const firstSlash = this.admitted.slashes;
        const firstIncluded = this.admitted.included.count();
        if (reports.stopped() || !this.admitted.admit(input, last, problems, reports)) {
            return;
        }
        for (let position = firstSlash; position < this.admitted.slashes; position += 1) {
            const row = rowAt(input.slashes, position);
            const moduleSpan = new Span(row.settings, row.moduleSpan.start, row.moduleSpan.end);
            const nameSpan = new Span(row.settings, row.nameSpan.start, row.nameSpan.end);
            this.discovery.slash(new SlashSetting(row.specifier, row.exported, moduleSpan, nameSpan));
        }
        if (input.settle()) {
            for (let position: uint32 = 0; position < this.admitted.roots.count(); position += 1) {
                this.discovery.begin(this.admitted.roots.at(position));
            }
        }
        for (let position = firstIncluded; position < this.admitted.included.count(); position += 1) {
            this.discovery.include(this.admitted.included.at(position));
        }
        for (let position: uint32 = 0; position < this.admitted.described.count(); position += 1) {
            this.discovery.include(this.admitted.described.at(position));
        }
        for (let position = this.ambients; position < rowCount(input.ambients); position += 1) {
            const row = rowAt(input.ambients, position);
            const place = new Span(row.settings, row.start, row.end);
            this.discovery.ambient(row.settings.instance, row.specifier, place, this.admitted.paths, reports);
        }
        this.ambients = rowCount(input.ambients);
        this.discovery.advance(this.admitted.catalog, this.admitted.paths, reports);
        if (input.firstDescription === null || reports.stopped()) {
            return;
        }
        for (let i: uint32 = 0; i < this.discovery.waitingCount(); i += 1) {
            if (!this.admitted.paths.row(this.discovery.waitingAt(i)).library) {
                problems.invalid(InputIssue.late("path", null));
                return;
            }
        }
    }

    select(this: mut<Collection>, input: mut<ProjectInput>, linux: boolean, reports: mut<Reports>): void {
        if (this.selected) {
            input.late = "wanted";
            return;
        }
        this.selected = true;
        selectSystem(this.discovery, this.admitted, linux, reports);
        this.requests = new Requests();
    }

    complete(): boolean {
        return this.discovery.waitingCount() === 0;
    }

    open(this: mut<Collection>): List<WantedModule> {
        this.requests.collect(this.discovery);
        return this.requests.open(this.discovery, this.admitted.paths, this.admitted.catalog);
    }

    spelled(this: mut<Collection>): List<string> {
        this.requests.collect(this.discovery);
        return this.requests.spelled();
    }
}
