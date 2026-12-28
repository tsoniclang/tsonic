import assert from "node:assert/strict";
import { existsSync, lstatSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const span = ["buffer", "uint64"];
export const fileEntries = [
    ["fs", "statNumbers", [...span, "uint8", ...span]],
    ["fs", "readLink", [...span, ...span]],
    ["fs", "removeFile", [...span, ...span]],
    ["fs", "removeFolder", [...span, ...span]],
    ["fs", "removeTree", [...span, ...span]],
    ["fs", "rename", [...span, ...span, ...span]],
    ["fs", "createLink", [...span, ...span, "uint8", ...span]],
    ["fs", "createDirectory", [...span, "uint32", ...span]]
];

function text(value) {
    const bytes = Buffer.from(value);
    return [bytes, BigInt(bytes.length)];
}

function metadata(call, path, follow) {
    const output = Buffer.alloc(64, 72);
    assert.equal(call(...text(path), Number(follow), output, 64n), 0);
    const info = (follow ? statSync : lstatSync)(path, { bigint: true });
    const scale = 1000000000n;
    const expected = [info.mode, info.size, info.mtimeNs / scale, info.mtimeNs % scale,
        info.dev, info.ino, info.atimeNs / scale, info.atimeNs % scale];
    assert.deepEqual(Array.from({ length: 8 }, (_, i) => output.readBigInt64LE(i * 8)), expected);
}

export function checkFiles(handle, names, claim, fresh) {
    const calls = Object.fromEntries(fileEntries.map(([module, name]) =>
        [name, handle.functions[names.entry([module, name])]]));
    const reply = Buffer.alloc(24, 61);
    assert.equal(calls.createDirectory(...text(fresh), 0o700, reply, 24n), 0);
    assert.deepEqual(reply, Buffer.alloc(24));
    assert.equal(statSync(fresh).mode & 0o777, 0o700 & ~process.umask());
    assert.equal(calls.createDirectory(...text(fresh), 0o700, reply, 24n), 2);
    assert.equal(claim(reply).readInt32LE(8), 17);
    const source = join(fresh, "ü-猫");
    const hard = join(fresh, "hard");
    const link = join(fresh, "link");
    const renamed = join(fresh, "renamed");
    writeFileSync(source, "contents", { flag: "wx" });
    assert.equal(calls.createLink(...text(source), ...text(hard), 0, reply, 24n), 0);
    assert.equal(statSync(hard).ino, statSync(source).ino);
    assert.equal(calls.createLink(...text("ü-猫"), ...text(link), 1, reply, 24n), 0);
    assert.equal(calls.readLink(...text(link), reply, 24n), 1);
    const result = claim(reply);
    assert.equal(result.readBigUInt64LE(), BigInt(result.length - 8));
    assert.equal(result.subarray(8).toString(), "ü-猫");
    metadata(calls.statNumbers, link, false);
    metadata(calls.statNumbers, link, true);
    assert.equal(calls.rename(...text(hard), ...text(renamed), reply, 24n), 0);
    assert.equal(existsSync(hard), false);
    assert.equal(readFileSync(renamed, "utf8"), "contents");
    for (const operation of [calls.removeFile, calls.removeFolder, calls.removeTree]) {
        assert.equal(operation(...text(hard), reply, 24n), 2);
        assert.equal(claim(reply).readInt32LE(8), 2);
    }
}
