import { tags } from "./tags.mjs";
import assert from "node:assert/strict";

const span = ["buffer", "uint64"];
const bool = "uint8",
    bits = "uint32",
    signed = "int32";
const source = {
    "network/address": { scopeIndex: span },
    "bridge/address": { resolveHost: [...span, "uint16", signed, bool, signed], resolveService: span },
    "network/socket": {
        open: [signed, bool],
        listen: [...span, signed],
        accept: span,
        finishConnect: span,
        halfClose: span,
        bufferSize: [...span, bool],
    },
    "bridge/socket": {
        bind: [...span, ...span],
        connect: [...span, ...span],
        datagramPeer: [...span, ...span],
        name: [...span, bool],
        receive: [...span, ...span],
        send: [...span, ...span, ...span],
    },
    "bridge/options": {
        reuse: [...span, bool],
        ipv6Only: span,
        resetOnClose: span,
        noDelay: [...span, bool],
        keepAlive: [...span, bool, bits],
        bufferSize: [...span, bool, bits],
        timeToLive: [...span, bool, bits],
        broadcast: [...span, bool],
        multicastLoopback: [...span, bool],
        membership: [...span, ...span, ...span, bool],
    },
};

export const networkEntries = Object.entries(source).flatMap(([module, rows]) =>
    Object.entries(rows).map(([name, inputs]) => [module, name, [...inputs, ...span]]),
);

function range(buffer) {
    return [buffer, BigInt(buffer.length)];
}

function address(port = 0, family = 4) {
    const name = Buffer.from("127.0.0.1");
    const record = Buffer.alloc(18 + name.length);
    record.writeInt32LE(family);
    record.writeUInt16LE(port, 4);
    record.writeBigUInt64LE(BigInt(name.length), 10);
    name.copy(record, 18);
    return record;
}

function socketName(data) {
    const port = data.readUInt16LE(4);
    assert(port > 0);
    assert.deepEqual(data, address(port));
    return port;
}

function text(response) {
    assert(response.length >= 8);
    const size = Number(response.readBigUInt64LE());
    assert(size > 0 && size <= response.length - 8);
    return response.subarray(8 + size);
}

function resolution(call) {
    const loop = Buffer.from(process.platform === "darwin" ? "lo0" : "lo");
    assert(call("scopeIndex", range(loop)).readUInt32LE() > 0);
    const ipv4 = Buffer.from("127.0.0.1");
    const list = call("resolveHost", [...range(ipv4), 12345, 4, 0, 0], 1);
    const count = Number(list.readBigUInt64LE());
    assert(count > 0);
    const item = address(12345);
    assert.equal(list.length, 8 + count * item.length);
    for (let i = 8; i < list.length; i += item.length) {
        assert.deepEqual(list.subarray(i, i + item.length), item);
    }
    const reverse = call("resolveService", range(item), 1);
    assert.equal(text(text(reverse)).length, 0);
}

function stream(call, open) {
    const server = open(4, 0),
        client = open(4, 0);
    call("reuse", [...range(server), 0]);
    call("bind", [...range(server), ...range(address())]);
    call("listen", [...range(server), 2]);
    const local = call("name", [...range(server), 0], 1);
    socketName(local);
    const waiting = call("accept", range(server));
    call("noDelay", [...range(client), 1]);
    call("keepAlive", [...range(client), 1, 2000]);
    call("resize", [...range(client), 0, 4096]);
    assert(call("bufferSize", [...range(client), 0]).readUInt32LE() > 0);
    call("connect", [...range(client), ...range(local)]);
    ready(call, server);
    call("finishConnect", range(client));
    const peer = call("name", [...range(client), 1], 1);
    assert.deepEqual(peer, local);
    const accepted = call("accept", range(server));
    const tag = tags("network/socket", "accept");
    assert.equal(waiting.readUInt32LE(), tag.none);
    assert.equal(accepted.readUInt32LE(), tag.some);
    const other = accepted.subarray(4, 20);
    try {
        assert(other.readBigUInt64LE() && other.readBigUInt64LE(8));
        call("halfClose", range(client));
        ready(call, other);
        call("resetOnClose", range(other));
    } finally {
        call("close", range(other));
    }
}

function ready(call, port) {
    const ports = Buffer.alloc(24),
        flags = Buffer.alloc(9);
    ports.writeBigUInt64LE(1n);
    port.copy(ports, 8);
    flags.writeBigUInt64LE(1n);
    const result = call("waitReady", [...range(ports), ...range(flags), 2000], 1);
    assert.equal(result.readBigUInt64LE(), 1n);
    assert.equal(result.readUInt32LE(8), 0);
}

function datagrams(call, open) {
    const server = open(4, 1),
        client = open(4, 1);
    call("bind", [...range(server), ...range(address())]);
    call("bind", [...range(client), ...range(address())]);
    const local = call("name", [...range(server), 0], 1);
    const remote = call("name", [...range(client), 0], 1);
    assert.notEqual(socketName(local), socketName(remote));
    call("broadcast", [...range(client), 0]);
    call("multicastLoopback", [...range(client), 1]);
    call("timeToLive", [...range(client), 0, 1]);
    const request = tags("bridge/socket", "send", 2);
    const response = tags("bridge/socket", "receive");
    const none = Buffer.from([request.none, 0, 0, 0]);
    const some = Buffer.concat([Buffer.from([request.some, 0, 0, 0]), local]);
    const rejected = call("membership", [...range(client), ...range(address(0, -1)), ...range(none), 1], 2);
    assert(rejected.includes("Expected multicast address"));
    const data = Buffer.from([255, 81, 0]);
    const buffer = Buffer.alloc(5, 42);
    assert.deepEqual(call("receive", [...range(server), ...range(buffer)], 1), Buffer.from([response.none, 0, 0, 0]));
    for (const destination of [some, none]) {
        if (destination === none) {
            call("datagramPeer", [...range(client), ...range(some)]);
        }
        const sent = call("send", [...range(client), ...range(data), ...range(destination)]);
        assert.equal(sent[0], 1);
        ready(call, server);
        const packet = call("receive", [...range(server), ...range(buffer)], 1);
        assert.equal(packet.readUInt32LE(), response.some);
        assert.equal(packet.readUInt32LE(4), data.length);
        assert.deepEqual(packet.subarray(8), remote);
        assert.deepEqual([...buffer], [...data, 42, 42]);
    }
    call("datagramPeer", [...range(client), ...range(none)]);
}

function methods(host, names, claim) {
    const index = new Map();
    for (const [module, name] of [...networkEntries, ["bridge/io", "close"], ["bridge/io", "waitReady"]]) {
        const key = name === "bufferSize" && module === "bridge/options" ? "resize" : name;
        const symbol = names.entry([...module.split("/"), name]);
        index.set(key, host.functions[symbol]);
    }
    return (name, args, status = 0) => {
        const output = Buffer.alloc(24);
        const code = index.get(name)(...args, output, 24n);
        const result = code === 1 || code === 2 ? claim(output) : output;
        assert.equal(code, status, name + " status " + code + " " + result.toString("hex"));
        return result;
    };
}

export function checkNetwork(host, names, claim) {
    const call = methods(host, names, claim);
    const ports = [];
    function open(family, datagram) {
        const port = call("open", [family, datagram]).subarray(0, 16);
        ports.push(port);
        return port;
    }
    try {
        resolution(call);
        const ipv6 = open(6, 0);
        call("ipv6Only", range(ipv6));
        stream(call, open);
        datagrams(call, open);
    } finally {
        const failures = [];
        for (const port of ports.reverse()) {
            try {
                call("close", range(port));
            } catch (error) {
                failures.push(error);
            }
        }
        if (failures.length) {
            throw new AggregateError(failures);
        }
    }
}
