import assert from "node:assert/strict";
import { isIP } from "node:net";
import { getPriority, hostname, networkInterfaces, release, type, userInfo } from "node:os";
import { read } from "./process.mjs";
import { recordTag, tags } from "./tags.mjs";

const span = ["buffer", "uint64"];
const query = "bridge/queries";
export const osEntries = [
    ["os", "processors", span],
    ["os", "accountDetails", ["uint32", ...span]],
    ["os", "networkSnapshot", span],
    ["os", "kernelSnapshot", span],
    ["os", "priority", ["int32", ...span, ...span]],
    ["os", "vmPages", span],
    ["os", "nativeCpus", span],
    [query, "capacity", span],
    [query, "bootTime", span],
    [query, "load", span],
];

function account(call) {
    const user = userInfo();
    const data = read(call("accountDetails", [user.uid], 1));
    const shell = tags("os", "accountDetails", null, "shell");
    assert.equal(data.word(), BigInt(user.gid));
    assert.equal(data.text(), user.homedir);
    assert.equal(data.tag(), user.shell === null ? shell.none : shell.some);
    if (user.shell !== null) {
        assert.equal(data.text(), user.shell);
    }
    assert.equal(data.word(), BigInt(user.uid));
    assert.equal(data.text(), user.username);
    data.finish();
}

function interfaces(call) {
    const data = read(call("networkSnapshot", [], 1));
    const host = networkInterfaces();
    const remaining = new Set();
    for (const [name, rows] of Object.entries(host)) {
        for (const row of rows) {
            remaining.add(name + "/" + row.address.split("%")[0]);
        }
    }
    const names = Array.from({ length: Number(data.word()) }, () => data.text());
    assert.equal(new Set(names).size, names.length);
    const count = Number(data.word());
    const scope = tags("os", "networkSnapshot", null, ["rows", "scope"]);
    assert(count > 0);
    for (let i = 0; i < count; i++) {
        const address = data.text(),
            family = data.tag(),
            internal = data.byte();
        const mac = data.text(),
            mask = data.text(),
            owner = names[data.tag()];
        const present = data.tag(),
            index = data.tag();
        assert(owner);
        assert.equal(isIP(address), family);
        assert.equal(isIP(mask), family);
        assert.equal(present, family === 6 ? scope.some : scope.none);
        if (family === 4) {
            assert.equal(index, 0);
        }
        // getifaddrs also returns interfaces which Node omits when the link is down.
        const row = host[owner]?.find(item => item.address.split("%")[0] === address);
        if (!row) {
            continue;
        }
        remaining.delete(owner + "/" + address);
        assert.equal(row.family, "IPv" + family);
        assert.equal(mask, row.netmask);
        if (mac) {
            assert.equal(mac, row.mac);
        }
        assert.equal(internal, Number(row.internal));
        assert.equal(index, row.scopeid ?? 0);
    }
    data.finish();
    assert.equal(remaining.size, 0);
}

function darwin(call) {
    for (const [name, field] of [
        ["capacity", "bytes"],
        ["bootTime", "epochMicros"],
        ["load", "fifteen"],
    ]) {
        const data = call(name, [], 0, 36);
        assert.equal(data.readUInt32LE(), recordTag(query, name, field));
        if (name === "load") {
            assert.equal(data.readBigInt64LE(28), 4294967296n);
        } else {
            assert(data.readBigInt64LE(4) > 0n);
        }
    }
    assert(call("vmPages", [], 0, 32).readBigInt64LE(24) > 0n);
    const cpus = read(call("nativeCpus", [], 1));
    const count = Number(cpus.word());
    assert(count > 0);
    for (let i = 0; i < count; i++) {
        assert(cpus.text().length > 0);
        cpus.tag();
        for (let j = 0; j < 5; j++) {
            assert(cpus.real() >= 0);
        }
    }
    cpus.finish();
}

export function checkOS(host, names, claim) {
    const call = (key, inputs = [], status = 0, size = 24) => {
        const [module] = osEntries.find(([, name]) => name === key);
        const operation = host.functions[names.entry([...module.split("/"), key])];
        const result = Buffer.alloc(size, 97);
        assert.equal(operation(...inputs, result, BigInt(size)), status, key);
        return status === 0 ? result : claim(result);
    };
    assert(call("processors").readUInt32LE() > 0);
    const kernel = read(call("kernelSnapshot", [], 1));
    assert.equal(kernel.text(), type());
    assert.equal(kernel.text(), hostname());
    assert.equal(kernel.text(), release());
    assert(kernel.text().length > 0 && kernel.text().length > 0);
    kernel.finish();
    const value = Buffer.alloc(8);
    value.writeUInt32LE(tags("os", "priority", 1).none);
    assert.equal(call("priority", [0, value, 8n]).readInt32LE(), getPriority());
    account(call);
    interfaces(call);
    if (process.platform === "darwin") {
        return darwin(call);
    }
    for (const [name, size] of [
        ["capacity", 36],
        ["bootTime", 36],
        ["load", 36],
        ["vmPages", 32],
        ["nativeCpus", 24],
    ]) {
        assert.match(call(name, [], 2, size).toString(), /Darwin (system|VM|CPU) query required/);
    }
}
