import { IdList } from "@base/identity/list";
import type { Entry } from "@program/rows/boundary";

export class CSharpOptions {
    entries: IdList<Entry>;

    constructor() { this.entries = new IdList<Entry>(); }
}
