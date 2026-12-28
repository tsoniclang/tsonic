import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createServer as listenTcp } from "node:net";
import { nativeFetch, nativeFetchGuardCreate, nativeResponseDetails, nativeResponseClone } from "../../../src/fetch.mjs";
import { wrapRequest } from "../../../src/fetch/platform.mjs";
import { nativeWebSocketCreate } from "../../../src/websocket.mjs";

const refused = { message: "ERR_TLS_UNAVAILABLE: TLS is not part of the library" };
const requests = [];
let connections = 0;

async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return "127.0.0.1:" + server.address().port;
}

function run(url, options, replayable = true) {
    return nativeFetch(wrapRequest(new Request(url, options), replayable), nativeFetchGuardCreate());
}

async function receive(request, response) {
    let bytes = "";
    for await (const chunk of request) bytes += chunk.toString();
    requests.push([request.method, bytes, request.headers.authorization, request.headers.cookie]);
    response.end("plain");
}

const trap = listenTcp(socket => {
    connections++;
    socket.destroy();
});
const other = createServer(receive);
const secure = "https://" + await listen(trap) + "/secret";
const external = "http://" + await listen(other) + "/check";
const plain = createServer((request, response) => {
    if (request.url === "/check") return receive(request, response);
    const [status, location] = {
        "/upgrade": [302, secure],
        "/second": [301, "/upgrade"],
        "/repeat": [307, "check"],
        "/post": [302, "check"],
        "/see": [303, "/check"],
        "/loop": [302, "/loop"],
        "/external": [308, external]
    }[request.url];
    response.writeHead(status, { location });
    response.end("redirect");
});
const base = "http://" + await listen(plain);
try {
    await assert.rejects(run(secure), refused);
    await assert.rejects(run("  " + secure.replace("https", "HtTpS") + " "), refused);
    await assert.rejects(run(base + "/second"), refused);
    assert.throws(() => nativeWebSocketCreate(secure.replace("https", "wss"), []), refused);
    assert.throws(() => nativeWebSocketCreate(secure, []), refused);
    const manual = await run(base + "/upgrade", { redirect: "manual" });
    assert.equal(manual.response.status, 302);
    assert.equal(manual.response.headers.get("location"), secure);
    await manual.response.body.cancel();
    await assert.rejects(run(base + "/upgrade", { redirect: "error" }), /fetch failed/);
    await assert.rejects(run(base + "/loop"), /fetch failed/);
    const replayed = await run(base + "/repeat", { method: "POST", body: "data" });
    assert.deepEqual(requests.pop(), ["POST", "data", undefined, undefined]);
    const copy = nativeResponseClone(replayed);
    assert.equal(nativeResponseDetails(copy).redirected, true);
    assert.equal(nativeResponseDetails(copy).url, base + "/check");
    assert.equal(await replayed.response.text(), "plain");
    assert.equal(await copy.response.text(), "plain");
    const post = await run(base + "/post", { method: "POST", body: "abc" });
    assert.equal(await post.response.text(), "plain");
    assert.deepEqual(requests.pop(), ["GET", "", undefined, undefined]);
    const headers = { authorization: "example", cookie: "test=example" };
    const cross = await run(base + "/external", { headers });
    assert.deepEqual(requests.pop(), ["GET", "", undefined, undefined]);
    assert.equal(await cross.response.text(), "plain");
    await assert.rejects(run(base + "/repeat", { method: "POST", body: "once" }, false), /fetch failed/);
    const see = await run(base + "/see", { method: "PUT", body: "once" }, false);
    assert.equal(await see.response.text(), "plain");
    assert.deepEqual(requests.pop(), ["GET", "", undefined, undefined]);
    const integrity = "sha256-" + createHash("sha256").update("plain").digest("base64");
    const checked = await run(base + "/repeat", { integrity });
    assert.equal(await checked.response.text(), "plain");
    await assert.rejects(run(base + "/repeat", { integrity: "sha256-aGVsbG8=" }), /integrity mismatch/);
    assert.equal(connections, 0);
} finally {
    for (const server of [plain, other, trap]) {
        server.close();
        server.closeAllConnections?.();
    }
}
