import { attrInline, attrDeprecated, attrCname, attrAlign, attrParameter, attrRecord, attrField } from "@program/rows/attributes";
import type { Reach } from "@program/targets/reach";
import type { InstanceKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import { TextIndex } from "@base/text/text-index";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { concat } from "../platform/format.js";
import { Mark } from "../tree/attribute.js";

class Imported implements ImplicitlyCopyable {
    readonly path: string;
    readonly derive: boolean;
    constructor(path: string, derive: boolean) {
        this.path = path;
        this.derive = derive;
    }
}

export class Markers {
    private ids: TextIndex;
    private rows: List<Imported>;

    constructor() {
        this.ids = new TextIndex(0xffff_fff0);
        this.rows = createList<Imported>();
    }

    add(this: mut<Markers>, id: string, path: string, derive: boolean): void {
        const i = this.ids.intern(id);
        if (i !== null && i === rowCount(this.rows)) appendRow(this.rows, new Imported(path, derive));
    }

    find(id: string): Imported | null {
        const index = this.ids.lookup(id);
        return index === null ? null : rowAt(this.rows, index);
    }
}

export function resolved(program: Program, markers: Markers, index: uint32): Mark | Refusal {
    const row = program.attributes.at(index);
    const site = siteOf(program, row.site);
    const core = row.core;
    if (core !== null && core.same(attrDeprecated)) {
        const notice = row.place.same(attrRecord) || row.place.same(attrParameter) || (row.place.same(attrField) && row.member !== "");
        return new Mark(notice ? "notice" : "deprecated", program.attributes.text(row), 0, null);
    }
    if (row.place.same(attrRecord)) return new Refusal("RUST_ATTRIBUTE", "Rust needs the distinct record alias for this attribute", site);
    if (row.place.same(attrParameter)) return new Refusal("RUST_ATTRIBUTE", "Rust cannot attach this marker to a parameter", site);
    if (core === null) {
        const item = markers.find(row.marker);
        if (item !== null && row.count === 0) {
            if (item.derive) return new Mark("derive", item.path, 0, null);
            if (item.path === "must_use" || item.path === "cold") return new Mark(item.path, "", 0, null);
        }
    } else {
        if (core.same(attrInline)) return new Mark("inline", "", 0, null);
        if (core.same(attrAlign) && program.attributes.alignment(row) <= 0x2000_0000) return new Mark("align", "", program.attributes.alignment(row), null);
        if (core.same(attrCname) && program.attributes.text(row) !== "main") return new Mark("cname", program.attributes.text(row), 0, null);
    }
    return new Refusal("RUST_ATTRIBUTE", concat("Rust cannot emit this attribute: ", row.marker), site);
}

// More than one closed instance can share a declaration and hence a name.
export function checkSymbols(program: Program, reach: Reach): Refusal | null {
    if (program.attributes.count() === 0) return null;
    let names = new TextIndex(0xffff_fff0);
    for (let i: uint32 = 0; i < reach.instances.count(); i += 1) {
        if (reach.instances.at(i) === 0) continue;
        const instance = program.rows.instances.at(new Id<InstanceKey>(i));
        const request = program.attributes.find(instance.origin, attrCname);
        if (request === null) continue;
        const name = program.attributes.text(request);
        if (names.lookup(name) !== null || names.intern(name) === null) {
            return new Refusal("RUST_ATTRIBUTE", concat("Duplicate Rust export: ", name), siteOf(program, request.site));
        }
    }
    return null;
}
