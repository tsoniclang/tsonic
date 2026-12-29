import { contains } from "common:text";
import { parse, stringify } from "@tsonic/json";

type Data = { id: uint32, amount: float64 };

class Row {
    readonly id: uint32;
    readonly tag: string | null;
    readonly text: string;

    constructor(id: uint32, tag: string | null, text: string) {
        this.id = id;
        this.tag = tag;
        this.text = text;
        if (id === 0) throw new Error("constructor");
    }
}

function reject(source: string, expected: string): void {
    try {
        parse<Row[]>(source);
    } catch (error) {
        if (error.message !== expected) throw move(error);
        return;
    }
    throw new Error("invalid input accepted");
}

function boundaries(): void {
    let long = "a";
    for (let power = 0; power < 16; power += 1) long += long;
    const suffix = "\u007f\u0080é茶😀";
    const text = long + suffix;
    if (parse<string>('"' + text + '"') !== text) throw new Error("plain run");
    const mixed = 'a"b\\c' + suffix;
    if (parse<string>(stringify<string>(mixed)) !== mixed) throw new Error("escaped run");
    for (const input of ['"a', '"aé', '"aé😀']) {
        let failed = false;
        try { parse<string>(input); }
        catch (error) {
            const end = input === '"a' ? 2 : input === '"aé' ? 3 : 5;
            if (!error.message.contains(`UTF-16 offset ${end} — unexpected end`)) throw move(error);
            failed = true;
        }
        if (!failed) throw new Error("truncation");
    }
}

export function main(): void {
    boundaries();
    const mixed = parse<Row[]>('[{"id2":[{}], "id" : 3, "text":"start😀\\tend"},'
        + '{"id":4,"tag":null,"te\\u0078t" : "tail"}, {"é😀":0,"id": 5,"text":""}]');
    if (stringify<Row[]>(mixed) !== '[{"id":3,"tag":null,"text":"start😀\\tend"},'
        + '{"id":4,"tag":null,"text":"tail"},{"id":5,"tag":null,"text":""}]') throw new Error("member cursor");
    reject('[{"id":1,"text":"prefix😀\\q"}]', '$[0].text at UTF-16 offset 27 — invalid escape');

    const rows = parse<Row[]>('[{"text":"é茶😀","id":1},{"\\u0069d":2,"tag":"a","text":"b\\nc"}]');
    if (rows.len() !== 2 || rows[0].tag !== null || rows[0].text !== "é茶😀") throw new Error("offsets");
    if (stringify<Row[]>(rows) !== '[{"id":1,"tag":null,"text":"é茶😀"},{"id":2,"tag":"a","text":"b\\nc"}]') {
        throw new Error("labels");
    }
    reject('[{"id":0,"text":"é茶😀"},?]', '$[1] at UTF-16 offset 24 — expected digit');
    reject('[{"id":0,"text":"é茶😀"}]', '$[0] — constructor at UTF-16 offset 1');
    reject('[{"id":1,"text":"é茶😀","\\u0069d":2}]', '$[0].id at UTF-16 offset 32 — duplicate name');

    const zero: float64 = 0;
    const list: Data[] = [{ id: 1, amount: 2 }, { id: 2, amount: 1.0 / zero }];
    try {
        stringify<Data[]>(list, 1);
    } catch (error) {
        if (error.message !== "$[1].amount — nonfinite number") throw move(error);
        return;
    }
    throw new Error("nonfinite value accepted");
}
