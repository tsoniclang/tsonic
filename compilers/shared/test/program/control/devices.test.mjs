import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/control/devices.tsonic.ts");
});

test("selected kernel instances retain distinct dense numbers across repeated requests", () => {
    assert.equal(client.devices(false), 7);
});

test("a device edge must name a selected instance", () => {
    assert.throws(() => client.devices(true), /Kernel instance was not selected/);
});
