import { find } from "common:text";
import { drop } from "lang:classes";
import { parse, stringify } from "@tsonic/json";
class Entry {
    readonly note: string | null;
    readonly empty: null;
    constructor(note: string | null, empty: null) {
        this.note = note;
        this.empty = empty;
    }
}
class Many {
    readonly items: int32[];
    constructor(...items: owned<int32[]>) { this.items = move(items); }
}
class Clean {
    readonly id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Clean>): void {}
}
export function main(): void {
    const absent = parse<Entry>("{}");
    if (absent.note !== null || stringify<Entry>(absent) !== '{"note":null,"empty":null}') throw new Error("absent");
    const present = parse<Entry>('{"note":"set","empty":null}');
    if ((present.note ?? "") !== "set" || stringify<Entry>(present) !== '{"note":"set","empty":null}') throw new Error("present");
    const many = parse<Many>('{"items":[1,2,3]}');
    if (stringify<Many>(many) !== '{"items":[1,2,3]}') throw new Error("rest output");
    if (many.items.len() !== 3 || many.items[2] !== 3) throw new Error("rest");
    const all = parse<Clean[]>('[{"id":2},{"id":3}]');
    if (stringify<Clean[]>(all) !== '[{"id":2},{"id":3}]') throw new Error("drop");
    try { parse<Clean[]>('[{"id":1},{"id":false}]'); }
    catch (e) { if (e.message.find("$[1].id") === null) throw new Error(e.message); return; }
    throw new Error("accepted wrong type");
}
