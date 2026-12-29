import assert from "node:assert/strict";
import { closeSync, readSync, writeSync } from "node:fs";
import { tags } from "./tags.mjs";

const child = "bridge/child";
const span = ["buffer", "uint64"];
const pair = [...span, ...span];
export const childEntries = [
    [child, "begin", pair],
    [child, "ports", pair],
    [child, "numbers", pair],
    [child, "retireChild", pair],
    [child, "reapChild", pair],
    [child, "signalChild", [...span, "int32", ...span]],
];

function word(n, width = 4) {
    const bytes = Buffer.alloc(width);
    if (width === 4) {
        bytes.writeUInt32LE(n);
    } else {
        bytes.writeBigUInt64LE(BigInt(n));
    }
    return bytes;
}

function text(value) {
    const data = Buffer.from(value);
    return Buffer.concat([word(data.length, 8), data]);
}

function list(values) {
    return Buffer.concat([word(values.length, 8), ...values.map(text)]);
}

function plan(file, command, channel = null, detached = false) {
    const choice = field => tags(child, "begin", 0, field);
    const tag = channel === null ? choice("channel").none : choice("channel").some;
    return Buffer.concat([
        list(["-c", command]),
        word(tag),
        word(channel ?? 0),
        word(choice("cwd").none),
        Buffer.of(Number(detached)),
        word(choice("environment").some),
        list(["VALUE=first", "VALUE=last"]),
        text(file),
        text("/bin:/usr/bin"),
        text("ignore"),
        text("ignore"),
        text("pipe"),
    ]);
}

function publish(entry, key, kind, claim) {
    const size = kind === "ports" ? 80 : 32;
    const fields = Buffer.alloc(size);
    const raw = kind === "numbers";
    const width = raw ? 4 : 16;
    const read = at => (raw ? fields.readInt32LE(at) : fields.subarray(at, at + width));
    const typed = property => tags(child, kind, null, property);
    const take = entry(child, kind);
    assert.equal(take(key, 16n, fields, BigInt(size - 1)), 3);
    assert.equal(take(key, 16n, fields, BigInt(size)), 0);
    assert.equal(fields.readUInt32LE(), typed("error").none);
    assert.equal(fields.readUInt32LE(4 + 2 * width), typed("input").none);
    assert.equal(fields.readUInt32LE(8 + 3 * width), typed("output").some);
    assert(fields.readInt32LE(size - 4) > 0);
    const exit = read(4 + width),
        output = read(12 + 3 * width);
    const other = raw ? "ports" : "numbers";
    const again = Buffer.alloc(raw ? 80 : 32);
    assert.equal(entry(child, other)(key, 16n, again, BigInt(again.length)), 2);
    assert.match(claim(again).toString(), /already claimed/);
    return { exit, output };
}

function waitReadable(entry, port, claim) {
    const reply = Buffer.alloc(24);
    const raw = typeof port === "number";
    const encoded = Buffer.concat([word(1, 8), raw ? word(port) : port]);
    const modes = Buffer.concat([word(1, 8), Buffer.of(0)]);
    const wait = entry(raw ? "descriptor" : "bridge/io", "waitReady");
    assert.equal(wait(encoded, BigInt(encoded.length), modes, 9n, 2000, reply, 24n), 1);
    assert.deepEqual(claim(reply), Buffer.concat([word(1, 8), word(0)]));
}

function collected(entry, key, exit, claim) {
    const reply = Buffer.alloc(24);
    waitReadable(entry, exit, claim);
    const reap = entry(child, "reapChild");
    assert.equal(reap(key, 16n, reply, 24n), 0);
    const code = reply.readInt32LE();
    assert.equal(reap(key, 16n, reply, 24n), 2);
    assert.match(claim(reply).toString(), /Already collected/);
    return code;
}

function outputText(entry, port) {
    const bytes = Buffer.alloc(32);
    if (typeof port === "number") {
        return bytes.toString("utf8", 0, readSync(port, bytes));
    }
    const position = Buffer.alloc(12),
        reply = Buffer.alloc(24);
    position.writeUInt32LE(tags("bridge/io", "read", 2).none);
    assert.equal(entry("bridge/io", "read")(port, 16n, bytes, 32n, position, 12n, reply, 24n), 0);
    assert.equal(reply.readUInt32LE(), tags("bridge/io", "read").some);
    return bytes.toString("utf8", 0, reply.readUInt32LE(4));
}

function launch(entry, input, claim, kind, signal) {
    const token = Buffer.alloc(24),
        reply = Buffer.alloc(24);
    const begin = entry(child, "begin");
    assert.equal(begin(input, BigInt(input.length), token, 23n), 3);
    assert.equal(begin(input, BigInt(input.length), token, 24n), 0);
    const key = token.subarray(0, 16);
    const close = value => {
        if (typeof value === "number") {
            closeSync(value);
        } else {
            assert.equal(entry("bridge/io", "close")(value, 16n, reply, 24n), 0);
        }
    };
    try {
        if (kind === null) {
            return;
        }
        const { exit, output } = publish(entry, key, kind, claim);
        try {
            if (signal) {
                assert.equal(entry(child, "signalChild")(key, 16n, 15, reply, 24n), 0);
                assert.equal(reply[0], 1);
            }
            assert.equal(collected(entry, key, exit, claim), signal ? -15 : 23);
            if (!signal) {
                assert.equal(outputText(entry, output), "last");
            }
        } finally {
            try {
                close(exit);
            } finally {
                close(output);
            }
        }
    } finally {
        assert.equal(entry(child, "retireChild")(key, 16n, reply, 24n), 0);
    }
}

export function checkChildren(host, names, claim) {
    const entry = (module, name) => host.functions[names.entry([...module.split("/"), name])];
    const absent = plan("/no-such-tsonic-test-child", "exit 0");
    const reply = Buffer.alloc(24);
    assert.equal(entry(child, "begin")(absent, BigInt(absent.length), reply, 24n), 2);
    assert.equal(claim(reply).readInt32LE(8), 2);
    for (const kind of ["ports", "numbers"]) {
        launch(entry, plan("/bin/sh", 'printf %s "$VALUE"; exit 23'), claim, kind, false);
        launch(entry, plan("/bin/sh", "exec /bin/sleep 3"), claim, kind, true);
    }
    launch(entry, plan("/bin/sh", "exit 0"), claim, null, false);
    launch(entry, plan("/usr/bin/python3", detachedChild(false), null, true), claim, "ports", false);
    inheritance(entry, claim, false);
    inheritance(entry, claim, true);
    abandoned(entry, claim);
}

function detachedChild(channel) {
    const lines = [
        "import os, sys",
        "if os.getsid(0) != os.getpid(): sys.exit(32)",
        "if os.getpgrp() != os.getpid(): sys.exit(33)",
    ];
    if (channel) {
        lines.push("os.write(3, (os.environ['TSONIC_PARENT_PID'] + ':' + os.environ['TSONIC_PARENT_FD']).encode())");
    }
    lines.push("sys.stdout.write(os.environ['VALUE'])", "sys.exit(23)");
    return lines.join("\n");
}

function withChannel(entry, run) {
    const pair = Buffer.alloc(24);
    assert.equal(entry("bridge/rights", "channelPair")(pair, 24n), 0);
    const source = pair.readInt32LE(),
        peer = pair.readInt32LE(4);
    try {
        run(source, peer);
    } finally {
        try {
            closeSync(source);
        } finally {
            closeSync(peer);
        }
    }
}

function inheritance(entry, claim, detached) {
    const script = 'printf %s "$TSONIC_PARENT_PID:$TSONIC_PARENT_FD" >&3; printf %s "$VALUE"; exit 23';
    withChannel(entry, (source, peer) => {
        const request = detached
            ? plan("/usr/bin/python3", detachedChild(true), source, true)
            : plan("/bin/sh", script, source);
        launch(entry, request, claim, "numbers", false);
        const data = Buffer.alloc(48);
        assert.equal(data.toString("utf8", 0, readSync(peer, data)), String(process.pid) + ":3");
    });
}

function abandoned(entry, claim) {
    const script = [
        "import os, select",
        "ready, _, _ = select.select([3], [], [], 3)",
        "os.write(3, os.read(3, 1) if ready else b'T')",
    ].join("\n");
    withChannel(entry, (source, peer) => {
        launch(entry, plan("/usr/bin/python3", script, source), claim, null, false);
        assert.equal(writeSync(peer, Buffer.from("R")), 1);
        waitReadable(entry, peer, claim);
        const response = Buffer.alloc(1);
        assert.equal(readSync(peer, response), 1);
        assert.equal(response.toString(), "R", "Retirement waited for the child before the program could write");
    });
}
