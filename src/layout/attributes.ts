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
    if (row.place === "record") return new Refusal("RUST_ATTRIBUTE", "Rust needs the distinct record alias for this attribute", site);
    if (row.place === "parameter") return new Refusal("RUST_ATTRIBUTE", "Rust cannot attach this warning to a parameter", site);
    if (row.library) {
        const item = markers.find(row.marker);
        if (item !== null && row.count === 0) {
            if (item.derive) return new Mark("derive", item.path, 0, null);
            if (item.path === "must_use" || item.path === "cold") return new Mark(item.path, "", 0, null);
        }
    } else {
        if (row.marker === "inline") return new Mark("inline", "", 0, null);
        if (row.marker === "deprecated") return new Mark("deprecated", row.text(), 0, null);
        if (row.marker === "align" && row.alignment() <= 0x2000_0000) return new Mark("align", "", row.alignment(), null);
        if (row.marker === "cname" && row.text() !== "main") return new Mark("cname", row.text(), 0, null);
    }
    return new Refusal("RUST_ATTRIBUTE", concat("Rust cannot emit this attribute: ", row.marker), site);
}
