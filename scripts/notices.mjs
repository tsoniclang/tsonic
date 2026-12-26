// Run with the Rust toolchain, Cargo.lock and cached crates of the native compiler build.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const [lock, install, ...homes] = process.argv.slice(2);
if (!install) throw Error("Expected command Cargo.lock, installation and optional Cargo homes");
if (!homes.length) homes.push(process.env.CARGO_HOME ?? join(homedir(), ".cargo"));
const caches = homes.flatMap(home => {
    const cache = join(home, "registry/cache");
    return readdirSync(cache, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => join(cache, d.name));
});

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const read = path => readFileSync(path, "utf8");
const rustc = (...args) => execFileSync("rustc", args, { encoding: "utf8" }).trim();

// Accept only the scalar package identities emitted by Cargo in lock format 4.
function packages(text) {
    const [header, ...entries] = text.split(/^\[\[package\]\]$/m);
    if (!/^version = 4$/m.test(header)) throw Error("Expected Cargo.lock version 4");
    return entries.map(entry => {
        const row = {};
        for (const line of entry.split("\n")) {
            if (!/^(name|version|source|checksum)\b/.test(line)) continue;
            const match = line.match(/^(\w+) = "([^"]+)"$/);
            if (!match || match[1] in row) throw Error("Unexpected Cargo.lock line " + line);
            row[match[1]] = match[2];
        }
        if (!/^[\w-]+$/.test(row.name ?? "") || !/^[\w.+-]+$/.test(row.version ?? "")) {
            throw Error("Invalid Cargo.lock package identity");
        }
        return row;
    });
}

function archive(id, checksum) {
    for (const path of caches) {
        try {
            const bytes = readFileSync(join(path, id + ".crate"));
            if (digest(bytes) === checksum) return bytes;
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
        }
    }
    throw Error("No cached archive matches Cargo.lock for " + id);
}

function crate(id, checksum) {
    const input = archive(id, checksum);
    const tar = (...args) => execFileSync("tar", args, { input, encoding: "utf8", maxBuffer: 8 << 20 });
    const names = tar("-tzf", "-").split("\n").filter(name =>
        name.startsWith(id + "/") && !name.endsWith("/") &&
        /\/(licen[cs]es?|authors|copying|notice|copyright)([.-]|$)/i.test(name)
    ).sort();
    if (!names.length) throw Error("No license text in " + id);
    return names.flatMap(name => {
        const text = tar("-xOzf", "-", name);
        if (!text.trim() || text.includes("\uFFFD")) throw Error("Review " + name);
        return [name, text];
    });
}

function standard() {
    const version = rustc("--version");
    const doc = join(rustc("--print", "sysroot"), "share/doc/rust");
    const page = read(join(doc, "COPYRIGHT-library.html"));
    if (!page.includes("Copyright notices for The Rust Standard Library")) throw Error("Review Rust notices");
    const text = page.replace(/<a href="(https?:[^"]+)">([^<]*)<\/a>/g, "$2 ($1)")
        .replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
    const parts = [version, "COPYRIGHT-library.html (plain text)", text];
    for (const name of ["Apache-2.0", "MIT", "BSD-2-Clause", "Unicode-3.0"]) {
        const file = "licenses/" + name + ".txt";
        parts.push(file, read(join(doc, file)));
    }
    return parts;
}

const mit = read(new URL("../LICENSE", import.meta.url));
const provider = JSON.parse(read(join(dirname(lock), "node_modules/@tsonic/node-rust/package.json")));
if (provider.name !== "@tsonic/node-rust" || provider.license !== "MIT") throw Error("Review node-rust license");
const local = new Set(["tsonic-rust", "tsonic_runtime", "node-rust"]);
const locked = read(lock);
const notices = [
    "Tsonic native Rust compiler", "Cargo.lock SHA-256 " + digest(locked),
    "The inventory includes build dependencies and entries for other platforms.",
    ...standard(),
];
for (const { name, version, source, checksum } of packages(locked)) {
    const id = name + "-" + version;
    if (source === "registry+https://github.com/rust-lang/crates.io-index") {
        notices.push(...crate(id, checksum));
    } else if (!source && local.delete(name)) {
        notices.push(id + " (Tsonic MIT license reproduced in LICENSE)");
    } else throw Error("Review package source for " + id);
}
if (local.size) throw Error("Missing compiler packages " + [...local].join(", "));
const license = [
    "Tsonic Rust compiler, runtime and node-rust provider", mit,
    "The shared compiler has its own MIT license in NOTICE-frontend.md.",
    "See NOTICE-rust.txt for the Rust standard library and dependency terms.",
];
writeFileSync(join(install, "LICENSE"), license.join("\n") + "\n", { flag: "wx" });
writeFileSync(join(install, "NOTICE-rust.txt"), notices.join("\n\n"), { flag: "wx" });
