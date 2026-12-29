import type { FailurePlan } from "@program/targets/selection/failure";
import { Id } from "@base/identity/id";
import { appendRow, createList, type List } from "@platform/list";
import { ById, ByName, type Choice } from "@program/targets/selection/selection";
import type { ModuleKey } from "@source/project";
import type { mut, uint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";
import { SuppliedLinks } from "./links.js";

// What the caller selects. For an application the list of entries is empty.
export class MojoOptions {
    entries: List<Choice>;
    links: SuppliedLinks;
    test: boolean;
    report: FailurePlan | null;

    constructor() {
        this.entries = createList<Choice>();
        this.links = new SuppliedLinks();
        this.test = false;
        this.report = null;
    }

    select(this: mut<MojoOptions>, entry: uint32): void {
        appendRow<Choice>(this.entries, new ById(new Id<Entry>(entry)));
    }

    named(this: mut<MojoOptions>, root: uint32, name: string): void {
        appendRow<Choice>(this.entries, new ByName(new Id<ModuleKey>(root), name));
    }
}
