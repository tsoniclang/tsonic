import type { InstanceId } from "@core/storage/key";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { Report, ReportSource } from "./report.js";
import type { FieldName } from "../layout/class.js";
import { appendRow, createList, type List } from "@platform/list";
import { Bounds } from "./arguments.js";
import { Markers } from "../layout/attributes.js";
import { Links } from "./links.js";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import { ById, ByName, type Choice } from "@program/targets/selection/selection";
import type { mut, uint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";

// What the caller selects. For an application the list of entries is empty.
export class RustOptions {
    entries: List<Choice>;
    bounds: Bounds;
    loops: List<uint32>;
    fields: List<FieldName>;
    classes: Links;
    links: Links;
    markers: Markers;
    test: boolean;
    modulePrefix: string;
    idle: InstanceId | null;
    executor: ExecutorPlan | null;
    report: ReportSource | Report | null;

    constructor() {
        this.bounds = new Bounds();
        this.test = false;
        this.modulePrefix = "";
        this.report = null;
        this.executor = null;
        this.idle = null;
        this.markers = new Markers();
        this.loops = createList<uint32>();
        this.fields = createList<FieldName>();
        this.classes = new Links();
        this.links = new Links();
        this.entries = createList<Choice>();
    }

    named(this: mut<RustOptions>, root: uint32, name: string): void {
        appendRow<Choice>(this.entries, new ByName(new Id<ModuleKey>(root), name));
    }

    select(this: mut<RustOptions>, entry: uint32): void {
        appendRow<Choice>(this.entries, new ById(new Id<Entry>(entry)));
    }
}
