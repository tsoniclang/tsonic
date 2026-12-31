import { PairIndex } from "../../base/identity/pair-index.js";
import { Error, move, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { createNames, findName, internName, type Names } from "../../platform/names.js";
import type { ModuleKey } from "../../source/project.js";
import type { Site } from "./boundary.js";

export class SourceComment {
    readonly doc: boolean;
    readonly trailing: boolean;
    readonly lines: List<string>;

    constructor(doc: boolean, trailing: boolean, lines: owned<List<string>>) {
        this.doc = doc;
        this.trailing = trailing;
        this.lines = move(lines);
    }
}

export class CommentGroup {
    readonly blankBefore: boolean;
    items: List<SourceComment>;

    constructor(blankBefore: boolean) {
        this.blankBefore = blankBefore;
        this.items = createList<SourceComment>();
    }
}

export class Comments {
    private names: Names;
    private files: PairIndex;
    private ranges: PairIndex;
    private sites: PairIndex;
    private groups: List<CommentGroup>;
    private readonly empty: CommentGroup;

    constructor() {
        this.names = createNames();
        this.files = new PairIndex();
        this.ranges = new PairIndex();
        this.sites = new PairIndex();
        this.groups = createList<CommentGroup>();
        this.empty = new CommentGroup(false);
    }

    private bind(this: mut<Comments>, site: Site, group: uint32): uint32 {
        const next = this.ranges.count();
        const range = this.ranges.insert(site.start, site.end, next) ?? next;
        return this.sites.insert(site.module.position, range, group) ?? group;
    }

    add(
        this: mut<Comments>,
        key: ModuleKey,
        site: Site,
        name: Site | null,
        blankBefore: boolean,
        comment: owned<SourceComment | null>,
    ): void {
        const instance = internName(this.names, key.instance);
        const source = internName(this.names, key.module);
        if (instance === null || source === null) {
            throw new Error("Source comment index exhausted");
        }
        this.files.insert(instance, source, site.module.position);
        const next = rowCount(this.groups);
        const group = this.bind(site, next);
        if (group === next) {
            appendRow(this.groups, new CommentGroup(blankBefore));
            if (name !== null) {
                this.bind(name, group);
            }
        }
        if (comment !== null) {
            appendRow(editRow(this.groups, group).items, move(comment));
        }
    }

    at(instance: string, source: string, start: uint32, end: uint32): borrow<CommentGroup, this> {
        const owner = findName(this.names, instance);
        const module = findName(this.names, source);
        if (owner === null || module === null) {
            return this.empty;
        }
        const file = this.files.lookup(owner, module);
        const range = this.ranges.lookup(start, end);
        if (file === null || range === null) {
            return this.empty;
        }
        const group = this.sites.lookup(file, range);
        if (group === null) {
            return this.empty;
        }
        return rowAt(this.groups, group);
    }
}
