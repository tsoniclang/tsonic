// Only the records used by the installed DNS clients. No forwarding or external lookup.
import { createSocket } from "node:dgram";
import { Resolver } from "node:dns/promises";
import assert from "node:assert/strict";
import { once } from "node:events";

const word = n => [n >> 8, n & 255];
const text = s => [s.length, ...Buffer.from(s)];
const host = s => [...text(s), ...text("test"), 0];

const records = [
    [1, [192, 0, 2, 1]],
    [28, [...Array(15).fill(0), 1]],
    [257, [128, ...text("issue"), ...Buffer.from("ca.test")]],
    [15, [...word(10), ...host("mail")]],
    [35, [...word(20), ...word(5), ...text("s"), ...text("SIP+D2U"), 0, ...host("sip")]],
    [2, host("ns")],
    [12, host("ptr")],
    [6, [...host("ns"), ...host("admin"), 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0, 5]],
    [33, [...word(3), ...word(7), ...word(8080), ...host("server")]],
    [52, [3, 1, 0, 1, 2, 255]],
    [16, [...text("one"), ...text("two")]],
];

function reply(query) {
    const end = query.indexOf(0, 12);
    if (end < 0 || query.length < end + 5) {
        return;
    }
    const name = query.toString("ascii", 13, 13 + query[12]).toLowerCase();
    if (name === "pending") {
        return;
    }
    const type = query.readUInt16BE(end + 1);
    const missing = name === "missing";
    const answers = missing
        ? []
        : name === "alias"
          ? [[5, host("target")]]
          : name === "pair"
            ? [
                  [52, [3, 1, 0, 42]],
                  [52, [3, 1, 0, 77]],
              ]
            : name === "custom"
              ? [[257, [0, ...text("validation"), ...Buffer.from("example")]]]
              : records.filter(([kind]) => type === 255 || type === kind);
    // Return the original ID and question. Each owner is a pointer to the question name.
    return Buffer.from([
        query[0],
        query[1],
        0x85,
        missing ? 3 : 0,
        0,
        1,
        ...word(answers.length),
        0,
        0,
        0,
        0,
        ...query.subarray(12, end + 5),
        ...answers.flatMap(([kind, data]) => [
            0xc0,
            12,
            ...word(kind),
            0,
            1,
            0,
            0,
            0,
            60,
            ...word(data.length),
            ...data,
        ]),
    ]);
}

export async function withDns(client) {
    const socket = createSocket("udp4");
    socket.on("message", (query, peer) => {
        const data = reply(query);
        if (data) {
            socket.send(data, peer.port, peer.address);
        }
    });
    socket.bind(0, "127.0.0.1");
    await once(socket, "listening");
    try {
        const server = "127.0.0.1:" + socket.address().port;
        // Verify the fixture with Node itself before testing the two public imports.
        const resolver = new Resolver({ timeout: 1000, tries: 1 });
        resolver.setServers([server]);
        const records = await resolver.resolveAny("record.test");
        assert.equal(records.filter(Boolean).length, 11);
        assert.ok(records.some(record => record.certUsage === 3));
        assert.equal((await resolver.resolveCaa("custom.test"))[0].validation, "example");
        const pair = await resolver.resolveTlsa("pair.test");
        assert.deepEqual(
            pair.map(row => new Uint8Array(row.data)[0]),
            [42, 77],
        );
        return await client(server);
    } finally {
        socket.close();
    }
}
