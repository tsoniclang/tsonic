import { PairIndex } from "../../base/identity/pair-index.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Error, move, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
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

export class Comments {
    private names: TextIndex;
    private files: PairIndex;
    private ranges: PairIndex;
    private sites: PairIndex;
    private groups: List<List<SourceComment>>;
    private readonly empty: List<SourceComment>;

    constructor() {
        this.names = new TextIndex(0xffff_ffff);
        this.files = new PairIndex();
        this.ranges = new PairIndex();
        this.sites = new PairIndex();
        this.groups = createList<List<SourceComment>>();
        this.empty = createList<SourceComment>();
    }

    private bind(this: mut<Comments>, site: Site, group: uint32): uint32 {
        const next = this.ranges.count();
        const range = this.ranges.insert(site.start, site.end, next) ?? next;
        return this.sites.insert(site.module.position, range, group) ?? group;
    }

    add(this: mut<Comments>, key: ModuleKey, site: Site, name: Site | null, comment: owned<SourceComment>): void {
        const instance = this.names.intern(key.instance);
        const source = this.names.intern(key.module);
        if (instance === null || source === null) {
            throw new Error("Source comment index exhausted");
        }
        this.files.insert(instance, source, site.module.position);
        const next = rowCount(this.groups);
        const group = this.bind(site, next);
        if (group === next) {
            appendRow(this.groups, createList<SourceComment>());
            if (name !== null) {
                this.bind(name, group);
            }
        }
        appendRow(editRow(this.groups, group), move(comment));
    }

    at(instance: string, source: string, start: uint32, end: uint32): borrow<List<SourceComment>, this> {
        const owner = this.names.lookup(instance);
        const module = this.names.lookup(source);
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
