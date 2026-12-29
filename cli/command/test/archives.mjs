import assert from "node:assert/strict";
import { readFile, symlink } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

function elfObject() {
    const bytes = Buffer.alloc(384);
    bytes.set([127, 69, 76, 70, 2, 1, 1]);
    bytes.writeUInt16LE(1, 16);
    bytes.writeUInt16LE(62, 18);
    bytes.writeUInt32LE(1, 20);
    bytes.writeUInt32LE(64, 40);
    bytes.writeUInt16LE(64, 52);
    bytes.writeUInt16LE(64, 58);
    bytes.writeUInt16LE(4, 60);
    const section = (start, type, at, size) => {
        bytes.writeUInt32LE(type, start + 4);
        bytes.writeUInt32LE(at, start + 24);
        bytes.writeUInt32LE(size, start + 32);
    };
    section(128, 1, 320, 1);
    bytes.writeUInt32LE(6, 136);
    bytes[320] = 0xc3;
    section(192, 3, 321, 7);
    bytes.write("fill", 322);
    section(256, 2, 336, 48);
    bytes.writeUInt32LE(2, 296);
    bytes.writeUInt32LE(24, 312);
    bytes.writeUInt32LE(1, 360);
    bytes[364] = 0x12;
    bytes[366] = 1;
    return bytes;
}

function machObject() {
    const bytes = Buffer.alloc(248);
    for (const [at, word] of [
        [0, 0xfeedfacf],
        [4, 0x0100000c],
        [12, 1],
        [16, 2],
        [20, 176],
        [32, 25],
        [36, 152],
        [96, 1],
        [144, 4],
        [152, 208],
        [168, 0x80000400],
        [184, 2],
        [188, 24],
        [192, 216],
        [196, 1],
        [200, 232],
        [204, 16],
        [208, 0xd65f03c0],
        [216, 1],
        [220, 0x10f],
    ]) {
        bytes.writeUInt32LE(word, at);
    }
    bytes.write("_fill", 233);
    return bytes;
}

function archive(...objects) {
    const parts = [Buffer.from("!<arch>\n")];
    for (const object of objects) {
        const name = "entry.o/".padEnd(48);
        parts.push(Buffer.from(name + String(object.length).padEnd(10) + "`\n"), object);
        if (object.length % 2) {
            parts.push(Buffer.from("\n"));
        }
    }
    return Buffer.concat(parts);
}

export function archives(command, folder, contract, write) {
    test("the handbook binds the documented archive and system query through an installed package", async () => {
        const page = await readFile(join(contract, "../../../../docs/handbook/modules/platform-bindings.md"), "utf8");
        const blocks = kind => [...page.matchAll(new RegExp("^```" + kind + "\\n([^]*?)^```", "gm"))].map(m => m[1]);
        const [declaration, caller, query] = blocks("ts sketch");
        const [settings] = blocks("json").map(text => JSON.parse(text));
        assert.deepEqual(settings.targets, ["rust", "csharp", "mojo"]);
        const at = join(folder, "book-bindings");
        await write(at, {
            "tsonic.json": JSON.stringify({ main: "src/main.ts", targets: ["x"] }),
            installed: "device@1 packages/device\n",
            "src/main.ts": caller,
            "packages/device/tsonic.json": JSON.stringify({ ...settings, targets: ["x"] }),
            "packages/device/src/buffer.ts": declaration,
            "packages/device/src/system.ts": query,
        });
        const check = async source => {
            await write(at, { "src/main.ts": source });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 0, result.errors);
        };
        await check(caller);
        await check('import { linux } from "device/system"; export function main(): void { if (linux()) { return; } }');
    });

    test("selected archives check machine, package, definitions and shared real files", async () => {
        const at = join(folder, "archives");
        const inputs = {
            lib: { linux: "a.a", macos: "mac.a" },
            alias: { linux: "local.a" },
            other: { linux: "b.a" },
            escaped: { linux: "away.a" },
            unused: { linux: "absent.a" },
        };
        const linux = archive(elfObject());
        await write(at, {
            "src/main.ts": "export function main(): void {}",
            "a.a": linux,
            "mac.a": archive(machObject()),
            "b.a": linux,
        });
        await write(folder, { "outside.a": linux });
        await symlink("a.a", join(at, "local.a"));
        await symlink("../outside.a", join(at, "away.a"));
        const request = async (names, valid) => {
            const settings = { main: "src/main.ts", targets: { x: { archives: names } }, archives: inputs };
            await write(at, { "tsonic.json": JSON.stringify(settings) });
            const result = await command(at, ["check"]);
            assert.equal(result.code, valid ? 0 : 1, names.join(", ") + result.errors);
            if (!valid) {
                assert.match(result.errors, /FILE06/);
            }
        };
        const first = "project lib linux fill";
        await request([first, first, "project alias linux fill", "project lib macos fill"], true);
        for (const name of [
            "project lib linux missing",
            "project escaped linux fill",
            "project unused linux fill",
            "other lib linux fill",
            "project other linux fill",
            "project lib unknown fill",
        ]) {
            await request([first, name], false);
        }
        const changed = (at, value) => {
            const bytes = elfObject();
            bytes[at] = value;
            return archive(bytes);
        };
        for (const bad of [
            changed(18, 183),
            changed(366, 0),
            changed(364, 0x11),
            changed(365, 2),
            changed(136, 2),
            changed(47, 1),
            archive(elfObject(), elfObject()),
            archive(machObject()),
            Buffer.from("!<thin>\n"),
            linux.subarray(0, -1),
        ]) {
            await write(at, { "a.a": bad });
            await request([first], false);
        }
    });
}
