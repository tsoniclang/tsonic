---
title: "A web server that counts lines"
description: "Send a text file in an HTTP request and count its lines as the bytes arrive. Run the server and a client together on a free local port."
spec: ["lld/16-our-libraries.md", "lld/09-concurrency.md", "lld/15-iteration-and-async.md", "lld/08-failure.md"]
---

Use the [Node package for your backend](../modules/packages.md).
On Rust enable the [`http` feature](../rust/libraries.md#enable-the-features-you-use).
The server and client run in one program, so you need only one
[platform run command](../command-line/build.md).

## Decide where a line ends

Count a line for each line feed. Also count a last line with no line feed. Empty input has zero lines. The [character code](../basics/characters.md) of a line feed is 10.

```ts {file="lines.ts" call='[lines(""), lines("Tea\n"), lines("Tea\nRice")]' gives="[0, 1, 2]"}
import { add } from "common:checked";

export function lines(text: string): uint32 {
    let count: uint32 = 0;
    for (const character of text) {
        if (character === char("\n")) {
            count = add(count, 1);
        }
    }
    if (!text.isEmpty() && !text.endsWith("\n")) {
        count = add(count, 1);
    }
    return count;
}
```

## Keep the count across pieces

An [HTTP request](../libraries/http.md) can split the body in the middle of a line. In UTF-8 the byte 10 occurs only as a line feed. Count that byte as you go. Remember whether anything follows the latest line feed. A pair of carriage return and line feed still ends just one line.

```ts {file="parts.ts" call="splitLine()" gives="2"}
import { add } from "common:checked";

export function splitLine(): uint32 {
    const parts: uint8[][] = [[84, 101], [97, 10, 82], [105, 99, 101]];
    let count: uint32 = 0;
    let unfinished = false;
    for (const part of parts) {
        for (const byte of part) {
            unfinished = byte !== 10;
            if (!unfinished) {
                count = add(count, 1);
            }
        }
    }
    return unfinished ? add(count, 1) : count;
}
```

## Choose the route

Accept `POST /lines`. Send 404 for any other path and 405 for a different method at this path. Read the request fields before passing the message on.

```ts {file="route.ts" call='[status("POST", "/lines"), status("GET", "/lines"), status("GET", "/")]' gives="[200, 405, 404]"}
export function status(method: string, path: string): uint32 {
    if (path !== "/lines") { return 404; }
    if (method !== "POST") { return 405; }
    return 200;
}
```

## Serve the request

Create a [program](../modules/programs.md) with the [Node library](../modules/packages.md). Save the next two files under `src`, using `main.ts` as the entry. `input.values()` gives an [async sequence](../concurrency/async-sequences.md) of byte lists. The count survives each wait. The program needs no copy of the whole body.

```ts {file="serve.ts" project="lines"}
import { add } from "common:checked";
import { IncomingMessage, ServerResponse } from "node:http";

export async function serve(input: owned<IncomingMessage>,
                            output: owned<ServerResponse>): Task<void> {
    if ((input.url ?? "") !== "/lines") {
        output.setStatusCode(404);
        await output.end("Unknown path");
        return;
    }
    if ((input.method ?? "") !== "POST") {
        output.setStatusCode(405);
        output.setHeader("allow", "POST");
        await output.end("Use POST");
        return;
    }
    let count: uint64 = 0;
    let unfinished = false;
    for await (const part of input.values()) {
        for (const byte of part) {
            unfinished = byte !== 10;
            if (!unfinished) {
                count = add(count, 1);
            }
        }
    }
    if (unfinished) { count = add(count, 1); }
    output.setHeader("content-type", "text/plain; charset=utf-8");
    await output.end(`${count}`);
}
```

## Run the client and server

Port zero asks the system for a free port. The client uses the resulting address for three requests. It sends a body only with POST. Read the status before handing the response to `text`. The [close after a wait](../libraries/http.md#close-after-a-wait) belongs on both the error and success paths.

```ts {file="main.ts" project="lines" prints="200 2\n405 Use POST\n404 Unknown path\n"}
import { createServer, request, RequestOptions } from "node:http";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";
import { serve } from "./serve.ts";

async function send(
    port: uint32,
    method: string,
    path: string
): Task<void> {
    let options = new RequestOptions("127.0.0.1", port);
    options.method = method;
    options.path = path;
    const client = request(options);
    if (method === "POST") {
        await client.end("Tea\nRice");
    } else {
        await client.end();
    }
    const reply = await client.response();
    const status = reply.statusCode ?? 0;
    const answer = await text(move(reply));
    stdout().write(`${status} ${answer}\n`);
}

export async function main(): Task<void> {
    const server = createServer(serve);
    const address = await server.listen(0, "127.0.0.1");
    try {
        await send(address.port, "POST", "/lines");
        await send(address.port, "GET", "/lines");
        await send(address.port, "GET", "/");
    } catch (error) {
        await server.close();
        throw move(error);
    }
    await server.close();
}
```

The first reply counts one complete line and one unfinished line. The next two exercise the route checks. No request needs a connection outside this machine.
