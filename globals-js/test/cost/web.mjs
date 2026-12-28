import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { hrtime } from "node:process";

export function bench(name) {
    const encoder = new TextEncoder(), decoder = new TextDecoder();
    const decimal = new Intl.NumberFormat("en-US");
    const data = readFileSync("unicode"), text = readFileSync("unicode", "utf8");
    let total = 0;
    const begin = hrtime.bigint();
    if (name === "encode") {
        for (let i = 0; i < 1000; i++) {
            const bytes = encoder.encode(text);
            if (bytes.length !== data.length || bytes[i] !== data[i]) throw new Error("encode");
            total += bytes.length;
        }
    } else if (name === "decode") {
        for (let i = 0; i < 1000; i++) {
            if (decoder.decode(data) !== text) throw new Error("decode");
            total++;
        }
    } else if (name === "intl") {
        for (let i = 0; i < 20000; i++) {
            const value = decimal.format(i + 0.25);
            if (i === 1234 && value !== "1,234.25") throw new Error(value);
            total += Buffer.byteLength(value);
        }
    } else throw new Error("unknown web case");
    return [hrtime.bigint() - begin, total];
}
