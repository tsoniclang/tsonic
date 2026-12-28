import type { EventPlan } from "@program/targets/selection/wait";
import type { Reports } from "./runtime/reports.js";
import type { BrokerEntries } from "./runtime/executor.js";
import { OutputNames } from "./names.js";
import { createList, type List } from "@platform/list";
import type { Choice } from "@program/targets/selection/selection";

export class CSharpOptions {
    events: EventPlan | null;
    reports: Reports | null;
    broker: BrokerEntries | null;
    reader: string[];
    identity: string;
    digest: ((text: string) => string) | null;
    names: OutputNames;
    markers: Map<string, string>;
    sites: Map<string, uint32>;
    nativeSources: boolean;
    test: boolean;
    internalOnly: boolean;
    sourceRoot: string;
    entries: List<Choice>;

    constructor() {
        this.events = null;
        this.reports = null;
        this.broker = null;
        this.reader = [];
        this.identity = "";
        this.digest = null;
        this.names = new OutputNames();
        this.markers = new Map<string, string>();
        this.sites = new Map<string, uint32>();
        this.nativeSources = false;
        this.test = false;
        this.internalOnly = false;
        this.sourceRoot = "";
        this.entries = createList<Choice>();
    }
}
