import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dlopen } from "node:ffi";
import { resolve } from "node:path";
import { configuration } from "../scripts/configuration.mjs";

function open(file, symbols) {
    const u = "uint64";
    const call = (...args) => ({ return: "uint32", arguments: args });
    const span = ["buffer", u];
    const names = ["transfer", "first", "selected", "limits", "requireName", "passField", "passFlag", "passSelection"];
    const rows = names.map(name => [symbols.entry(["items", name]), call(...span, ...span)]);
    return dlopen(resolve(file), {
        ...Object.fromEntries(rows),
        [symbols.entry(["ranges", "include"])]: call(...span, "int32", ...span),
        [symbols.take]: call(u, u, ...span),
        [symbols.release]: call(u, u),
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

function invoke(service, operation, input, status, extra = []) {
    const output = Buffer.alloc(24, 67);
    const { symbols, functions, module } = service;
    const entry = functions[symbols.entry([module, operation])];
    assert.equal(entry(input, BigInt(input.length), ...extra, output, 24n), status, operation);
    if (status !== 1 && status !== 2) {
        return output;
    }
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
    for (let i = 0; i < two.length; i++) {
        invoke(service, "transfer", two.subarray(0, i), 3);
    }
    invoke(service, "transfer", Buffer.concat([two, size(0)]), 3);
    invoke(service, "transfer", size(0x100000000n), 3);
    invoke(service, "transfer", size(0xffffffff), 3);
    invoke(service, "selected", counted(Buffer.from([1, 2])), 3);
    for (const [at, value] of [
        [0, 2],
        [4, 2],
        [13, 255],
    ]) {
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

function tags(graph, operation) {
    const types = new Map(graph.shapes.map(type => [type.id, type]));
    const entry = graph.operations.find(item => item.name === operation);
    const union = types.get(entry.result.type);
    return Object.fromEntries(union.parts.map((part, i) => [types.get(part.type).family, i]));
}

function alternatives(service, graph) {
    const field = tags(graph, "passField");
    const flags = tags(graph, "passFlag");
    const absent = Buffer.from([field.null, 0, 0, 0]);
    const text = Buffer.concat([Buffer.from([field.string, 0, 0, 0]), counted(Buffer.from("雪\u0000"))]);
    const number = Buffer.from([field.int32, 0, 0, 0, 0, 0, 0, 128]);
    for (const bytes of [absent, text, number]) {
        assert.deepEqual(invoke(service, "passField", bytes, 1), bytes);
    }
    invoke(service, "passField", Buffer.alloc(4, 3), 3);
    invoke(service, "passField", Buffer.concat([absent, size(0)]), 3);
    const none = Buffer.alloc(12);
    none[0] = flags.null;
    const flag = Buffer.alloc(12);
    flag[0] = flags.boolean;
    flag[4] = 1;
    const integer = Buffer.alloc(12);
    integer[0] = flags.int64;
    integer.writeBigInt64LE(-3n, 4);
    for (const bytes of [none, flag, integer]) {
        assert.deepEqual(invoke(service, "passFlag", bytes, 0), Buffer.concat([bytes, Buffer.alloc(12)]));
    }
    const nested = Buffer.concat([text, size(3), none, flag, integer]);
    assert.deepEqual(invoke(service, "passSelection", nested, 1), nested);
    nested[nested.length - 13] = 1;
    invoke(service, "passSelection", nested, 3);
    flag[5] = 1;
    invoke(service, "passFlag", flag, 3);
    none[11] = 1;
    invoke(service, "passFlag", none, 3);
}

function intervals(service) {
    const pair = (start, stop) => {
        const record = Buffer.alloc(8);
        record.writeInt32LE(start);
        record.writeInt32LE(stop, 4);
        return record;
    };
    for (const [value, start, stop] of [
        [-2147483648, -2147483648, 5],
        [3, 2, 5],
        [2147483647, 2, 2147483647],
    ]) {
        const reply = invoke(service, "include", pair(2, 5), 0, [value]);
        assert.deepEqual(reply, Buffer.concat([pair(start, stop), Buffer.alloc(16)]));
    }
    const failure = invoke(service, "include", pair(5, 2), 2, [3]);
    assert.equal(failure.subarray(16, 16 + Number(failure.readBigUInt64LE(8))).toString(), "Reversed interval");
}

export function checkItems(file, symbols, graph) {
    using handle = open(file, symbols);
    const service = { symbols, functions: handle.functions, module: "items" };
    roundTrip(service);
    alternatives(service, graph);
    intervals({ ...service, module: "ranges" });
}

if (import.meta.main) {
    const [, , file, graph, identity = "@example/vendor", version = "1.0.0"] = process.argv;
    const { symbols } = configuration({
        identity,
        version,
        prefix: "service",
        instance: "example",
        systems: ["linux", "macos"],
        consumers: ["csharp", "mojo"],
        consumerPackage: "@example/client",
        provider: "sample:",
    });
    checkItems(file, symbols, JSON.parse(readFileSync(graph, "utf8")));
}
