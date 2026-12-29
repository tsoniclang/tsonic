import { toBytes } from "common:text";
import { TextDecoder } from "js:text";
import { hrtime, stdout } from "node:process";
import { readFileSync } from "node:fs";

export async function bench(name: string): Task<void> {
    let decoder = new TextDecoder();
    const data = readFileSync("unicode");
    const text = readFileSync("unicode", "utf8");
    let total: uint32 = 0;
    const begin = hrtime();
    if (name === "encode") {
        for (let i: uint32 = 0; i < 1000; i += 1) {
            const bytes = text.toBytes();
            if (bytes.len() !== data.len() || bytes[i] !== data[i]) {
                throw new Error("encode");
            }
            total += bytes.len();
        }
    } else if (name === "decode") {
        for (let i: uint32 = 0; i < 1000; i += 1) {
            if (decoder.decode(data) !== text) {
                throw new Error("decode");
            }
            total += 1;
        }
    } else {
        throw new Error("unknown web case");
    }
    stdout().write(`${hrtime() - begin} ${total}\n`);
}
