import { TextEncoder, TextDecoder } from "js:globals";
import { NumberFormat } from "js:intl";
import { hrtime, stdout } from "node:process";
import { readFileSync } from "node:fs";

export async function bench(name: string): Task<void> {
    const encoder = new TextEncoder();
    let decoder = new TextDecoder();
    const decimal = new NumberFormat("en-US");
    const data = readFileSync("unicode");
    const text = readFileSync("unicode", "utf8");
    let total: uint32 = 0;
    const begin = hrtime();
    if (name === "encode") {
        for (let i: uint32 = 0; i < 1000; i += 1) {
            const bytes = encoder.encode(text);
            if (bytes.count !== data.count || bytes[i] !== data[i]) throw new Error("encode");
            total += bytes.count;
        }
    } else if (name === "decode") {
        for (let i: uint32 = 0; i < 1000; i += 1) {
            if (decoder.decode(data) !== text) throw new Error("decode");
            total += 1;
        }
    } else if (name === "intl") {
        for (let i: uint32 = 0; i < 20000; i += 1) {
            const value = decimal.format(float64(i) + 0.25);
            if (i === 1234 && value !== "1,234.25") throw new Error(value);
            total += value.byteCount;
        }
    } else throw new Error("unknown web case");
    stdout().write(`${hrtime() - begin} ${total}\n`);
}
