import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { hrtime } from "node:process";

class Item {
    constructor({ id, name }) {
        if (!Number.isInteger(id) || id < 0 || id > 4294967295 || typeof name !== "string") {
            throw new Error("item type");
        }
        this.id = id;
        this.name = name;
    }
}

function check(item) {
    if (item.id !== 1234 || item.name !== "sapphires") {
        throw new Error("item");
    }
    return item.id;
}

const entry = row => new Item(row);

export function bench(name) {
    const document = readFileSync("list.json", "utf8");
    const text = '{"id":1234,"name":"sapphires"}';
    const item = new Item(JSON.parse(text));
    const list = JSON.parse(document).map(entry);
    let total = 0;
    const start = hrtime.bigint();
    if (name === "parseClass") {
        for (let i = 0; i < 20000; i++) {
            total += check(new Item(JSON.parse(text)));
        }
    } else if (name === "writeClass") {
        for (let i = 0; i < 20000; i++) {
            const value = JSON.stringify(item);
            if (value !== text) {
                throw new Error("item text");
            }
            total += Buffer.byteLength(value);
        }
    } else if (name === "parseList") {
        for (let i = 0; i < 256; i++) {
            const values = JSON.parse(document).map(entry);
            if (values.length !== 128) {
                throw new Error("list count");
            }
            for (const item of values) {
                total += check(item);
            }
        }
    } else if (name === "writeList") {
        for (let i = 0; i < 256; i++) {
            const value = JSON.stringify(list);
            if (value !== document) {
                throw new Error("list text");
            }
            total += Buffer.byteLength(value);
        }
    } else {
        throw new Error("unknown JSON case");
    }
    return [hrtime.bigint() - start, total];
}
