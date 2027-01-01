import { OutputNames } from "./names.js";
import { createList, type List } from "@platform/list";
import type { Choice } from "@program/targets/publication/select";

export class CSharpOptions {
    identity: string;
    styleNames: boolean;
    names: OutputNames;
    markers: Map<string, string>;
    sites: Map<string, uint32>;
    nativeSources: boolean;
    test: boolean;
    internalOnly: boolean;
    sourceRoot: string;
    entries: List<Choice>;

    constructor() {
        this.identity = "";
        this.styleNames = true;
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
