import type { Reports } from "./reports.js";
import type { WaitEntries } from "./executor.js";
import { OutputNames } from "./names.js";
import { createList, type List } from "@platform/list";
import type { Choice } from "@program/targets/selection/selection";

export class CSharpOptions {
    reports: Reports | null;
    wait: WaitEntries | null;
    reader: string[];
    identity: string;
    digest: ((text: string) => string) | null;
    names: OutputNames;
    markers: Map<string, string>;
    sites: Map<string, uint32>;
    test: boolean;
    internalOnly: boolean;
    sourceRoot: string;
    entries: List<Choice>;

    constructor() {
        this.reports = null;
        this.wait = null;
        this.reader = [];
        this.identity = "";
        this.digest = null;
        this.names = new OutputNames();
        this.markers = new Map<string, string>();
        this.sites = new Map<string, uint32>();
        this.test = false;
        this.internalOnly = false;
        this.sourceRoot = "";
        this.entries = createList<Choice>();
    }
}
