import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dlopen } from "node:ffi";
import { tags } from "./tags.mjs";

const span = ["buffer", "uint64"];
const module = "process/native";
const privateStdin = [
    "import os, subprocess, sys, termios",
    "master, slave = os.openpty()",
    "before = termios.tcgetattr(slave)",
    "subprocess.run(sys.argv[1:], stdin=slave, check=True, timeout=8)",
    "if termios.tcgetattr(slave) != before: raise RuntimeError('Terminal mode leaked')",
].join("\n");

export function checkTerminalState(file, names) {
    const keys = ["terminalState", "updateRawMode", "retireTerminal"].map(name =>
        names.entry(["process", "native", name]),
    );
    const args = [process.execPath, import.meta.filename, file, ...keys, names.take];
    execFileSync("python3", ["-c", privateStdin, ...args, "tty"], { timeout: 10000 });
    execFileSync(process.execPath, [...args.slice(1), "file"], { timeout: 10000, stdio: ["ignore", "pipe", "pipe"] });
}

function mask(value) {
    const tag = tags(module, "updateRawMode", 1);
    const buffer = Buffer.alloc(5);
    buffer.writeUInt32LE(value === null ? tag.none : tag.some);
    buffer[4] = value === true ? 1 : 0;
    return buffer;
}

function claim(take, reply) {
    const size = reply.readBigUInt64LE(16);
    assert(size > 0n && size < 65536n);
    const bytes = Buffer.alloc(Number(size));
    assert.equal(take(reply.readBigUInt64LE(), reply.readBigUInt64LE(8), bytes, size), 0);
    return bytes;
}

function check(calls, tty) {
    const [create, update, retire, take] = calls;
    const slot = Buffer.alloc(24),
        reply = Buffer.alloc(24);
    assert.equal(create(slot, 24n), 0);
    const key = slot.subarray(0, 16);
    function apply(value, status = 0) {
        assert.equal(update(key, 16n, mask(value), 5n, reply, 24n), status);
        if (status) {
            return claim(take, reply);
        }
        assert(reply[0] <= 1);
        return reply[0] === 1;
    }
    const settings = () => execFileSync("stty", ["-g"], { stdio: ["inherit", "pipe", "pipe"], encoding: "utf8" });
    const original = tty ? settings() : null;
    try {
        assert.equal(apply(null), false);
        if (tty) {
            assert.equal(apply(true), true);
            assert.notEqual(settings(), original);
            assert.equal(apply(true), true);
            assert.equal(apply(null), true);
            assert.equal(apply(false), false);
            assert.equal(settings(), original);
            assert.equal(apply(false), false);
            assert.equal(apply(true), true);
        } else {
            assert.equal(apply(true, 2).readInt32LE(8), 25);
            assert.equal(apply(false), false);
        }
    } finally {
        assert.equal(retire(key, 16n, reply, 24n), 0);
    }
    if (tty) {
        assert.equal(settings(), original);
    }
    assert.equal(apply(null, 2).toString("utf8", 16, 21), "EBADF");
}

if (import.meta.main) {
    const [file, create, update, retire, take, mode] = process.argv.slice(2);
    const entry = (...args) => ({ return: "uint32", arguments: [...args, ...span] });
    using library = dlopen(file, {
        [create]: entry(),
        [update]: entry(...span, ...span),
        [retire]: entry(...span),
        [take]: entry("uint64", "uint64"),
    });
    check(
        [create, update, retire, take].map(name => library.functions[name]),
        mode === "tty",
    );
}
