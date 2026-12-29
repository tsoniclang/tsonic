import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { byteCount } from "common:text";
import { Buffer } from "node:buffer";
import { hash, createHmac } from "node:crypto";
import { EventEmitter } from "node:events";
import {
    readFileSync,
    writeFileSync,
    readdirSync,
    createReadStream,
    createWriteStream,
    ReadDirectoryOptions,
} from "node:fs";
import { normalize } from "node:path";
import { hrtime, stdout } from "node:process";
import { URL } from "js:url";
import { gzipSync } from "node:zlib";

async function stream(): Task<uint32> {
    const input = createReadStream("data");
    const output = createWriteStream("generated");
    let total: uint32 = 0;
    while (true) {
        const chunk = await input.read();
        if (chunk === null) {
            break;
        }
        total += chunk.len();
        await output.write(move(chunk));
    }
    await output.end();
    return total;
}

function events(): uint32 {
    const emitter = new EventEmitter<uint32>();
    const count = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const left = count.clone();
    const right = count.clone();
    const a = emitter.on(
        "message",
        move((n: uint32): void => {
            left.value.store(left.value.load() + n);
        }),
    );
    const b = emitter.on(
        "message",
        move((n: uint32): void => {
            right.value.store(right.value.load() + n);
        }),
    );
    for (let i: uint32 = 0; i < 200000; i += 1) {
        if (!emitter.emit("message", i % 7)) {
            throw new Error("listener");
        }
    }
    a.close();
    b.close();
    return count.value.load();
}

function paths(name: string): uint32 {
    let total: uint32 = 0;
    for (let i: uint32 = 0; i < 50000; i += 1) {
        if (name === "path") {
            const path = normalize("/srv/site/../public//assets/./style.css");
            if (path !== "/srv/public/assets/style.css") {
                throw new Error(path);
            }
            total += path.byteCount();
        } else {
            const url = new URL("https://example.org/docs/../guide/start?section=1#top");
            const path = url.pathname();
            if (url.hostname() !== "example.org" || path !== "/guide/start") {
                throw new Error(path);
            }
            total += path.byteCount();
        }
    }
    return total;
}

function digest(input: Slice<uint8>, keyed: boolean): uint32 {
    const key = Buffer.from("sample key");
    const expected = keyed
        ? "cdb208c11869d0a88351f64e1f883a1f276f997a754f0a147410f20474f675c1"
        : "d147c9d5f260f9e1991b277d145d31f04e04cab39b728d62ec210454351df5e3";
    let total: uint32 = 0;
    for (let i: uint32 = 0; i < 2000; i += 1) {
        let value: string;
        if (keyed) {
            let mac = createHmac("sha256", key);
            mac.update(input);
            value = mac.digest("hex");
        } else {
            value = hash("sha256", input);
        }
        if (value !== expected) {
            throw new Error("digest");
        }
        total += value.byteCount();
    }
    return total;
}

export async function bench(name: string): Task<void> {
    const data = readFileSync("unicode");
    const text = readFileSync("unicode", "utf8");
    let options = new ReadDirectoryOptions();
    options.recursive = true;
    let total: uint32 = 0;
    const start = hrtime();
    if (name === "whole") {
        for (let i: uint32 = 0; i < 64; i += 1) {
            const source = readFileSync("data");
            writeFileSync("generated", source);
            total += source.len();
        }
    } else if (name === "stream") {
        for (let i: uint32 = 0; i < 32; i += 1) {
            const size = await stream();
            total += size;
        }
    } else if (name === "walk") {
        for (let i: uint32 = 0; i < 128; i += 1) {
            const names = readdirSync("tree", options);
            if (names.len() !== 264) {
                throw new Error("entry count");
            }
            for (const path of names) {
                total += path.byteCount();
            }
        }
    } else if (name === "buffer") {
        for (let i: uint32 = 0; i < 1000; i += 1) {
            const bytes = Buffer.from(text, "utf8");
            if (bytes.len() !== data.len() || bytes[i] !== data[i]) {
                throw new Error("buffer");
            }
            total += bytes.len();
        }
    } else if (name === "gzip") {
        for (let i: uint32 = 0; i < 1000; i += 1) {
            const bytes = gzipSync(data);
            if (bytes[0] !== 31 || bytes[1] !== 139) {
                throw new Error("gzip");
            }
            total += bytes.len();
        }
    } else if (name === "hash" || name === "hmac") {
        total = digest(data, name === "hmac");
    } else if (name === "events") {
        total = events();
    } else if (name === "path" || name === "url") {
        total = paths(name);
    } else {
        throw new Error("unknown case");
    }
    stdout().write(`${hrtime() - start} ${total}\n`);
}
