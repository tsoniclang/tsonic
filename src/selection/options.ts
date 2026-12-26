import { OutputNames } from "./names.js";
import { IdList } from "@base/identity/list";
import type { Entry } from "@program/rows/boundary";

export class CSharpOptions {
    reader: string[];
    identity: string;
    digest: ((text: string) => string) | null;
    names: OutputNames;
    markers: Map<string, string>;
    sites: Map<string, uint32>;
    test: boolean;
    internalOnly: boolean;
    sourceRoot: string;
    entries: IdList<Entry>;

    constructor() {
        this.reader = [];
        this.identity = "";
        this.digest = null;
        this.names = new OutputNames();
        this.markers = new Map<string, string>();
        this.sites = new Map<string, uint32>();
        this.test = false;
        this.internalOnly = false;
        this.sourceRoot = "";
        this.entries = new IdList<Entry>();
    }
}
