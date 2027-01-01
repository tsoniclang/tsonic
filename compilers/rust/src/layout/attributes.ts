import {
    attrInline,
    attrDeprecated,
    attrCname,
    attrAlign,
    attrPacked,
    attrParameter,
    attrRecord,
    attrField,
} from "@program/rows/attributes";
import { TextIndex } from "@base/text/text-index";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { concat } from "../platform/format.js";
import { Mark } from "../tree/attribute.js";

class Imported implements ImplicitlyCopyable {
    readonly path: string;
    readonly derive: boolean;
    constructor(path: owned<string>, derive: boolean) {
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
        if (i !== null && i === rowCount(this.rows)) {
            appendRow(this.rows, new Imported(path, derive));
        }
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
        const notice =
            row.place.same(attrRecord) ||
            row.place.same(attrParameter) ||
            (row.place.same(attrField) && row.member !== "");
        return new Mark(notice ? "notice" : "deprecated", program.attributes.text(row), 0, null);
    }
    if (row.place.same(attrRecord)) {
        return new Refusal(
            "RUST_ATTRIBUTE",
            "A structural record alias has no separate Rust layout. Declare a class of its own and put the attribute on that class.",
            site,
        );
    }
    if (row.place.same(attrParameter)) {
        return new Refusal("RUST_ATTRIBUTE", "Rust cannot attach this marker to a parameter", site);
    }
    if (core === null) {
        const item = markers.find(row.marker);
        if (item !== null && row.count === 0) {
            if (item.derive) {
                return new Mark("derive", item.path, 0, null);
            }
            if (item.path === "must_use" || item.path === "cold") {
                return new Mark(item.path, "", 0, null);
            }
        }
    } else {
        if (core.same(attrInline)) {
            return new Mark("inline", "", 0, null);
        }
        if (core.same(attrPacked)) {
            return new Mark("packed", "", 0, null);
        }
        if (core.same(attrAlign) && program.attributes.alignment(row) <= 0x2000_0000) {
            return new Mark("align", "", program.attributes.alignment(row), null);
        }
        if (core.same(attrCname) && program.attributes.text(row) !== "main") {
            return new Mark("cname", program.attributes.text(row), 0, null);
        }
    }
    return new Refusal("RUST_ATTRIBUTE", concat("Rust cannot emit this attribute: ", row.marker), site);
}
