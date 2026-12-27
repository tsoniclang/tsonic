import { test } from "node:test";
import assert from "node:assert/strict";
import { compileClient } from "../../../bootstrap/client.mjs";

test("Ticket places the test at Choose and keeps the request in its own frame", async () => {
    const api = await compileClient("test/verify/random/placement.tsonic.ts");
    for (const failure of [false, true]) assert.equal(api.ticketPrefixes(failure), true);
    for (const failure of [false, true]) for (const late of [false, true]) {
        assert.equal(api.placedTicket(failure, late), true, JSON.stringify({failure, late}));
    }
});
