import assert from "node:assert/strict";
import {
    closeSync,
    fstatSync,
    existsSync,
    linkSync,
    lstatSync,
    readFileSync,
    statfsSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { join } from "node:path";

const span = ["buffer", "uint64"];
export const fileEntries = [
    ["fs", "statNumbers", [...span, "uint8", ...span]],
    ["fs", "readLink", [...span, ...span]],
    ["fs", "removeFile", [...span, ...span]],
    ["fs", "removeFolder", [...span, ...span]],
    ["fs", "removeTree", [...span, ...span]],
    ["fs", "rename", [...span, ...span, ...span]],
    ["fs", "createDirectory", [...span, "uint32", ...span]],
    ["fs", "changeOwner", [...span, "int32", "int32", "uint8", ...span]],
    ["fs", "accessPath", [...span, "uint32", ...span]],
    ["fs", "changeTimes", [...span, ...span, "uint8", ...span]],
    ["fs", "fileSystemNumbers", [...span, ...span]],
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
    const expected = [
        info.mode,
        info.size,
        info.mtimeNs / scale,
        info.mtimeNs % scale,
        info.dev,
        info.ino,
        info.atimeNs / scale,
        info.atimeNs % scale,
    ];
    assert.deepEqual(
        Array.from({ length: 8 }, (_, i) => output.readBigInt64LE(i * 8)),
        expected,
    );
}

function properties(calls, path) {
    const reply = Buffer.alloc(24);
    const before = statSync(path);
    assert.equal(calls.accessPath(...text(path), 0, reply, 24n), 0);
    assert.equal(calls.changeOwner(...text(path), -1, -1, 1, reply, 24n), 0);
    const times = Buffer.alloc(32);
    const values = [1600000001n, 23000000n, 1600000002n, 45000000n];
    values.forEach((value, i) => times.writeBigInt64LE(value, i * 8));
    assert.equal(calls.changeTimes(...text(path), times, 32n, 1, reply, 24n), 0);
    const info = statSync(path, { bigint: true });
    assert.equal(info.uid, BigInt(before.uid));
    assert.equal(info.gid, BigInt(before.gid));
    assert.equal(info.atimeNs, values[0] * 1000000000n + values[1]);
    assert.equal(info.mtimeNs, values[2] * 1000000000n + values[3]);
    const output = Buffer.alloc(56);
    assert.equal(calls.fileSystemNumbers(...text(path), output, 56n), 0);
    const stats = statfsSync(path, { bigint: true });
    const fields = Array.from({ length: 7 }, (_, i) => output.readBigInt64LE(i * 8));
    assert.deepEqual(fields.slice(0, 3), [stats.type, stats.bsize, stats.blocks]);
    assert(fields[4] <= fields[3] && fields[3] <= fields[2]);
    assert(fields[6] <= fields[5]);
}

export const directoryEntry = ["fs", "directoryEntries", [...span, ...span]];

function entries(call, path, claim) {
    const reply = Buffer.alloc(24);
    const status = call(...text(path), reply, 24n);
    if (status === 2) {
        throw Error("directoryEntries failed " + JSON.stringify(claim(reply).toString()));
    }
    assert.equal(status, 1);
    const data = claim(reply);
    assert.equal(data.readBigUInt64LE(0), 3n);
    const kinds = data.subarray(8, 11);
    assert.equal(data.readBigUInt64LE(11), 3n);
    let offset = 19;
    const found = [];
    for (const kind of kinds) {
        const count = Number(data.readBigUInt64LE(offset));
        offset += 8;
        found.push([data.toString("utf8", offset, offset + count), kind]);
        offset += count;
    }
    assert.equal(offset, data.length);
    assert.deepEqual(found.sort(), [
        ["link", 10],
        ["renamed", 8],
        ["ü-猫", 8],
    ]);
}

export function checkFiles(handle, names, claim, fresh, directory) {
    const calls = Object.fromEntries(
        fileEntries.map(([module, name]) => [name, handle.functions[names.entry([module, name])]]),
    );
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
    linkSync(source, hard);
    assert.equal(statSync(hard).ino, statSync(source).ino);
    symlinkSync("ü-猫", link);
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
    properties(calls, source);
    if (directory) {
        entries(handle.functions[names.entry(["fs", "directoryEntries"])], fresh, claim);
    }
}

export const transferEntry = ["bridge/transfer", "open", [...span, "uint32", "uint32", ...span]];

export function checkOpen(open, claim, path) {
    const result = Buffer.alloc(24, 99);
    const create = 2 | 4 | 32;
    assert.equal(open(...text(path), create, 0o640, result, 23n), 3);
    assert.equal(existsSync(path), false);
    assert.equal(open(...text(path), 1, 0, result, 24n), 2);
    assert.equal(claim(result).readInt32LE(8), 2);
    assert.equal(open(...text(path), create, 0o640, result, 24n), 0);
    const fd = result.readInt32LE();
    assert(fd >= 0);
    try {
        assert.deepEqual(result.subarray(4), Buffer.alloc(20));
        assert.equal(fstatSync(fd).mode & 0o777, 0o640 & ~process.umask());
        writeFileSync(fd, "consumer");
    } finally {
        closeSync(fd);
    }
    assert.throws(() => fstatSync(fd), { code: "EBADF" });
    assert.equal(open(...text(path), create, 0o640, result, 24n), 2);
    assert.equal(claim(result).readInt32LE(8), 17);
    assert.equal(readFileSync(path, "utf8"), "consumer");
}
