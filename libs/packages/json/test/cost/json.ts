import { byteCount } from "common:text";
import { parse, stringify } from "@tsonic/json";
import { readFileSync } from "node:fs";
import { hrtime, stdout } from "node:process";

class Item {
    readonly id: uint32;
    readonly name: string;
    constructor(id: uint32, name: string) {
        this.id = id;
        this.name = name;
    }
}

function check(item: Item): uint32 {
    if (item.id !== 1234 || item.name !== "sapphires") {
        throw new Error("item");
    }
    return item.id;
}

export async function bench(name: string): Task<void> {
    const document = readFileSync("list.json", "utf8");
    const text = '{"id":1234,"name":"sapphires"}';
    const item = parse<Item>(text);
    const list = parse<Item[]>(document);
    let total: uint32 = 0;
    const start = hrtime();
    if (name === "parseClass") {
        for (let i: uint32 = 0; i < 20000; i += 1) {
            total += check(parse<Item>(text));
        }
    } else if (name === "writeClass") {
        for (let i: uint32 = 0; i < 20000; i += 1) {
            const value = stringify<Item>(item);
            if (value !== text) {
                throw new Error("item text");
            }
            total += value.byteCount();
        }
    } else if (name === "parseList") {
        for (let i: uint32 = 0; i < 256; i += 1) {
            const values = parse<Item[]>(document);
            if (values.len() !== 128) {
                throw new Error("list count");
            }
            for (const entry of values) {
                total += check(entry);
            }
        }
    } else if (name === "writeList") {
        for (let i: uint32 = 0; i < 256; i += 1) {
            const value = stringify<Item[]>(list);
            if (value !== document) {
                throw new Error("list text");
            }
            total += value.byteCount();
        }
    } else {
        throw new Error("unknown JSON case");
    }
    stdout().write(`${hrtime() - start} ${total}\n`);
}
