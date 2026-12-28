import assert from "node:assert/strict";
import { dlopen } from "node:ffi";
import { resolve } from "node:path";
import { configuration } from "../scripts/configuration.mjs";

function open(file, symbols) {
    const u = "uint64";
    const call = (...args) => ({ return: "uint32", arguments: args });
    const span = ["buffer", u];
    const names = ["transfer", "first", "selected", "limits", "requireName"];
    const rows = names.map(name => [symbols.entry(["items", name]), call(...span, ...span)]);
    return dlopen(resolve(file), {
        ...Object.fromEntries(rows),
        [symbols.take]: call(u, u, ...span),
        [symbols.release]: call(u, u)
    });
}

function size(n) {
    const word = Buffer.alloc(8);
    word.writeBigUInt64LE(BigInt(n));
    return word;
}

function counted(bytes) {
    return Buffer.concat([size(bytes.length), bytes]);
}

function invoke(service, operation, input, status) {
    const output = Buffer.alloc(24, 67);
    const { symbols, functions } = service;
    const entry = functions[symbols.entry(["items", operation])];
    assert.equal(entry(input, BigInt(input.length), output, 24n), status, operation);
    if (status !== 1 && status !== 2) return output;
    const slot = output.readBigUInt64LE();
    const turn = output.readBigUInt64LE(8);
    const n = output.readBigUInt64LE(16);
    assert(n <= 4096n);
    const payload = Buffer.alloc(Number(n));
    assert.equal(functions[symbols.take](slot, turn, payload, n), 0);
    assert.equal(functions[symbols.release](slot, turn), 3);
    return payload;
}

function roundTrip(service) {
    const limits = Buffer.alloc(16);
    limits.writeBigInt64LE(-(1n << 63n));
    limits.writeBigInt64LE((1n << 63n) - 1n, 8);
    const text = counted(Buffer.from("雪\u0000ö"));
    const bytes = counted(Buffer.from([0, 255, 3]));
    // The checked field sequence is enabled, label, limits, payload.
    const item = Buffer.concat([Buffer.from([1, 0, 0, 0, 1]), text, limits, bytes]);
    const absent = Buffer.concat([Buffer.alloc(5), size(0), limits, size(0)]);
    const two = Buffer.concat([size(2), item, absent]);
    assert.deepEqual(invoke(service, "transfer", two, 1), two);
    assert.deepEqual(invoke(service, "transfer", size(0), 1), size(0));
    assert.deepEqual(invoke(service, "first", item, 1), text);
    assert.deepEqual(invoke(service, "limits", limits, 0), Buffer.concat([limits, size(0)]));
    const flags = counted(Buffer.from([1, 0, 1]));
    const matches = Buffer.from([0, 0, 0, 0, 2, 0, 0, 0]);
    assert.deepEqual(invoke(service, "selected", flags, 1), Buffer.concat([size(2), matches]));
    for (let i = 0; i < two.length; i++) invoke(service, "transfer", two.subarray(0, i), 3);
    invoke(service, "transfer", Buffer.concat([two, size(0)]), 3);
    invoke(service, "transfer", size(0x100000000n), 3);
    invoke(service, "transfer", size(0xffffffff), 3);
    invoke(service, "selected", counted(Buffer.from([1, 2])), 3);
    for (const [at, value] of [[0, 2], [4, 2], [13, 255]]) {
        const invalid = Buffer.from(item);
        invalid[at] = value;
        invoke(service, "first", invalid, 3);
    }
    absent[4] = 1;
    invoke(service, "first", absent, 3);
    const failure = invoke(service, "requireName", Buffer.alloc(0), 2);
    assert.equal(failure.readUInt32LE(), 0xffffffff);
    assert.equal(failure.subarray(16, 16 + Number(failure.readBigUInt64LE(8))).toString(), "Missing item name");
}

export function checkItems(file, symbols) {
    using handle = open(file, symbols);
    roundTrip({ symbols, functions: handle.functions });
}

if (import.meta.main) {
    const [, , file, identity = "@example/vendor", version = "1.0.0"] = process.argv;
    const { symbols } = configuration({ identity, version, prefix: "service", instance: "example",
        systems: ["linux", "macos"], consumers: ["csharp", "mojo"], consumerPackage: "@example/client", provider: "sample:" });
    checkItems(file, symbols);
}
