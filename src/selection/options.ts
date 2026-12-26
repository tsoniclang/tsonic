import { IdList } from "@base/identity/list";
import type { Entry } from "@program/rows/boundary";

export class CSharpOptions {
    test: boolean;
    entries: IdList<Entry>;

    constructor() { this.test = false; this.entries = new IdList<Entry>(); }
}
