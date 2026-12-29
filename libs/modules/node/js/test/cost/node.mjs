import { Buffer } from "node:buffer";
import { hash, createHmac } from "node:crypto";
import { EventEmitter, once } from "node:events";
import { readFileSync, writeFileSync, readdirSync, createReadStream, createWriteStream } from "node:fs";
import { normalize } from "node:path";
import { hrtime } from "node:process";
import { URL } from "node:url";
import { gzipSync } from "node:zlib";

async function stream() {
    const output = createWriteStream("written");
    let total = 0;
    for await (const chunk of createReadStream("data")) {
        total += chunk.length;
        if (!output.write(chunk)) {
            await once(output, "drain");
        }
    }
    output.end();
    await once(output, "close");
    return total;
}

function events() {
    const emitter = new EventEmitter();
    let count = 0;
    const a = n => {
        count += n;
    };
    const b = n => {
        count += n;
    };
    emitter.on("message", a);
    emitter.on("message", b);
    for (let i = 0; i < 200000; i++) {
        if (!emitter.emit("message", i % 7)) {
            throw new Error("listener");
        }
    }
    emitter.off("message", a);
    emitter.off("message", b);
    return count;
}

function paths(name) {
    let total = 0;
    for (let i = 0; i < 50000; i++) {
        if (name === "path") {
            const path = normalize("/srv/site/../public//assets/./style.css");
            if (path !== "/srv/public/assets/style.css") {
                throw new Error(path);
            }
            total += Buffer.byteLength(path);
        } else {
            const url = new URL("https://example.org/docs/../guide/start?section=1#top");
            const path = url.pathname;
            if (url.hostname !== "example.org" || path !== "/guide/start") {
                throw new Error(path);
            }
            total += Buffer.byteLength(path);
        }
    }
    return total;
}

function digest(input, keyed) {
    const key = Buffer.from("sample key");
    const expected = keyed
        ? "cdb208c11869d0a88351f64e1f883a1f276f997a754f0a147410f20474f675c1"
        : "d147c9d5f260f9e1991b277d145d31f04e04cab39b728d62ec210454351df5e3";
    let total = 0;
    for (let i = 0; i < 2000; i++) {
        const value = keyed ? createHmac("sha256", key).update(input).digest("hex") : hash("sha256", input);
        if (value !== expected) {
            throw new Error("digest");
        }
        total += Buffer.byteLength(value);
    }
    return total;
}

export async function bench(name) {
    const data = readFileSync("unicode"),
        text = readFileSync("unicode", "utf8");
    const options = { recursive: true };
    let total = 0;
    const start = hrtime.bigint();
    if (name === "whole") {
        for (let i = 0; i < 64; i++) {
            const source = readFileSync("data");
            writeFileSync("written", source);
            total += source.length;
        }
    } else if (name === "stream") {
        for (let i = 0; i < 32; i++) {
            total += await stream();
        }
    } else if (name === "walk") {
        for (let i = 0; i < 128; i++) {
            const names = readdirSync("tree", options);
            if (names.length !== 264) {
                throw new Error("entry count");
            }
            for (const path of names) {
                total += Buffer.byteLength(path);
            }
        }
    } else if (name === "buffer") {
        for (let i = 0; i < 1000; i++) {
            const bytes = Buffer.from(text, "utf8");
            if (bytes.length !== data.length || bytes[i] !== data[i]) {
                throw new Error("buffer");
            }
            total += bytes.length;
        }
    } else if (name === "gzip") {
        for (let i = 0; i < 1000; i++) {
            const bytes = gzipSync(data);
            if (bytes[0] !== 31 || bytes[1] !== 139) {
                throw new Error("gzip");
            }
            total += bytes.length;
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
    return [hrtime.bigint() - start, total];
}
