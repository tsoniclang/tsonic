import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createServer as listenTcp } from "node:net";
import {
    nativeFetch,
    nativeFetchGuardCreate,
    nativeFetchGuardCancel,
    nativeResponseDetails,
    nativeResponseClone,
} from "../../../src/fetch/host.js";
import { wrapRequest } from "../../../src/fetch/platform.mjs";
import { nativeWebSocketCreate } from "../../../src/websocket/host.js";

const refused = { message: "ERR_TLS_UNAVAILABLE: TLS is not part of the library" };
const requests = [];
const modes = [];
const uploads = [];
const onRedirect = Promise.withResolvers();

async function upload(request, response) {
    const chunks = [];
    for await (const chunk of request) {
        chunks.push(chunk);
    }
    uploads.push({ bytes: Buffer.concat(chunks), type: request.headers["content-type"] });
    if (request.url === "/body") {
        response.end("done");
    } else {
        response.writeHead(request.url === "/first" ? 307 : 308, {
            location: request.url === "/first" ? "/again" : "/body",
        });
        response.end();
    }
}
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
    for await (const chunk of request) {
        bytes += chunk.toString();
    }
    requests.push([request.method, bytes, request.headers.authorization, request.headers.cookie]);
    response.end("plain");
}

const trap = listenTcp(socket => {
    connections++;
    socket.destroy();
});
const other = createServer(receive);
const secure = "https://" + (await listen(trap)) + "/secret";
const external = "http://" + (await listen(other)) + "/check";
const plain = createServer((request, response) => {
    if (["/first", "/again", "/body"].includes(request.url)) {
        return upload(request, response);
    }
    if (request.url === "/repeat" || request.url === "/check") {
        modes.push([request.url, request.headers["sec-fetch-mode"]]);
    }
    if (request.url === "/waiting") {
        onRedirect.resolve();
        return;
    }
    if (request.url === "/hide") {
        response.writeHead(302, { location: "/refer", "referrer-policy": "origin, no-referrer, unknown" });
        return response.end();
    }
    if (request.url === "/refer") {
        return response.end(request.headers.referer ?? "absent");
    }
    if (request.url === "/chunks") {
        response.write("before");
        return response.end("after");
    }
    if (request.url === "/check") {
        return receive(request, response);
    }
    const [status, location] = {
        "/upgrade": [302, secure],
        "/wait": [302, "/waiting"],
        "/digest": [302, "/chunks"],
        "/second": [301, "/upgrade"],
        "/repeat": [307, "check"],
        "/post": [302, "check"],
        "/see": [303, "/check"],
        "/loop": [302, "/loop"],
        "/external": [308, external],
    }[request.url];
    response.writeHead(status, { location });
    response.end("redirect");
});
const base = "http://" + (await listen(plain));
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
    const firstHop = modes.length;
    const opaque = await run(base + "/repeat", { mode: "no-cors" });
    assert.deepEqual(modes.slice(firstHop), [
        ["/repeat", "no-cors"],
        ["/check", "no-cors"],
    ]);
    assert.equal(await opaque.response.text(), "plain");
    assert.equal(opaque.redirected, true);
    await assert.rejects(run(base + "/second", { mode: "no-cors" }), refused);
    await assert.rejects(run(base + "/repeat", { mode: "no-cors", redirect: "manual" }), /fetch failed/);
    await assert.rejects(run(base + "/repeat", { mode: "no-cors", redirect: "error" }), /fetch failed/);
    const hidden = await run(base + "/hide", { referrer: base + "/a", referrerPolicy: "unsafe-url" });
    assert.equal(await hidden.response.text(), "absent");

    const digest = (algorithm, text) => algorithm + "-" + createHash(algorithm).update(text).digest("base64");
    const strong = digest("sha512", "beforeafter"),
        otherDigest = digest("sha512", "before");
    const weak = digest("sha256", "beforeafter");
    const full = await run(base + "/digest", { integrity: otherDigest + " " + strong });
    assert.equal(await full.response.text(), "beforeafter");
    await assert.rejects(run(base + "/digest", { integrity: weak + " " + otherDigest }), /integrity mismatch/);

    const large = Uint8Array.from({ length: 256 * 1024 + 17 }, (_, i) => i % 251);
    const form = new FormData();
    form.append("text", "a😀b");
    form.append("file", new Blob([large], { type: "application/octet-stream" }), "sample.bin");
    for (const body of [large, form]) {
        const result = await run(base + "/first", { method: "POST", body });
        assert.equal(await result.response.text(), "done");
        assert.equal(uploads.length, 3);
        assert.deepEqual(uploads[1], uploads[0]);
        assert.deepEqual(uploads[2], uploads[0]);
        if (body === form) {
            assert.match(uploads[0].type, /^multipart\/form-data; boundary=/);
            assert.ok(uploads[0].bytes.includes(large));
        } else {
            assert.deepEqual(uploads[0].bytes, Buffer.from(large));
        }
        uploads.length = 0;
    }
    const stream = new ReadableStream({
        start(control) {
            control.enqueue(large);
            control.close();
        },
    });
    await assert.rejects(run(base + "/first", { method: "PUT", body: stream, duplex: "half" }, false), /fetch failed/);
    assert.equal(uploads.length, 1);

    const guard = nativeFetchGuardCreate();
    const pending = nativeFetch(wrapRequest(new Request(base + "/wait")), guard);
    const canceled = assert.rejects(pending, { message: "stop redirect" });
    await Promise.race([
        onRedirect.promise,
        pending.then(() => {
            throw new Error("expected a pending redirect");
        }),
    ]);
    nativeFetchGuardCancel(guard, "stop redirect");
    await canceled;
    assert.equal(connections, 0);
} finally {
    for (const server of [plain, other, trap]) {
        server.close();
        server.closeAllConnections?.();
    }
}
