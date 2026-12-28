---
title: "A local HTTP server"
description: "Accept a request, send a response and read it in a client. Run both ends in the same program."
spec: ["lld/16-our-libraries.md", "lld/09-concurrency.md", "lld/15-iteration-and-async.md", "lld/03-ownership.md"]
---

## Open and close a port

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

[Install the Node package](../modules/packages.md) for your backend.
For Rust enable the [HTTP feature](../rust/libraries.md#enable-the-features-you-use).

```sh
cargo add --path node_modules/@tsonic/node-native --features http
cargo fetch
```

The [Node library](../modules/packages.md) supplies both ends of an HTTP exchange. An HTTP server listens at an address and a port number. The address `127.0.0.1` accepts connections from this machine only. Request port `0` to let the system choose a free port. The result of `listen` gives the actual number.

```ts {file="listen.ts" prints="Listening\n"}
import { createServer } from "node:http";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const server = createServer();
    const address = await server.listen(0, "127.0.0.1");
    try {
        if (address.port > 0) {
            stdout().write("Listening\n");
        }
    } finally {
        await server.close();
    }
}
```

Both `listen` and `close` give [tasks](../concurrency/async.md). Here the `try` body does no waiting. The [finally block](../errors/finally.md) can wait for the close.

## Serve requests until stopped

Save this as `src/main.ts` in a [program](../modules/programs.md). The server listens on port 8080, so choose a machine where that port is free. On the [targets in this example](../reference/targets.md#tasks-and-async-sequences), `await server.closed()` keeps `main` waiting until the server closes. If the server is not listening, the wait ends immediately.

```ts {file="main.ts" entry="main" result="compiles"}
import { createServer, IncomingMessage, ServerResponse } from "node:http";

async function welcome(input: owned<IncomingMessage>,
                       output: owned<ServerResponse>): Task<void> {
    output.setHeader("content-type", "text/plain; charset=utf-8");
    await output.end("Welcome\n");
}

export async function main(): Task<void> {
    const server = createServer(welcome);
    await server.listen(8080, "127.0.0.1");
    await server.closed();
}
```

Start the server in one terminal.

```sh
npx tsonic build
```

For JavaScript run `node out/js/start.mjs`. For Mojo compile the output and run it.

```sh
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

For C# run `dotnet run -c Release`. For Rust run `cargo run --release`.

Run the following command in another terminal. Each call prints `Welcome`. Press Ctrl+C in the first terminal to stop serving.

```sh
curl http://127.0.0.1:8080/
```

## Describe a request

A request has a method such as `GET` and a path such as `/tea`. Use `RequestOptions` to set them. These settings alone do not contact a server.

```ts {file="request.ts" call="describe()" gives='"GET /tea"'}
import { RequestOptions } from "node:http";

export function describe(): string {
    let options = new RequestOptions("127.0.0.1", 8080);
    options.method = "GET";
    options.path = "/tea";
    return (options.method ?? "") + " " + (options.path ?? "");
}
```

## Answer a request

Pass a function to `createServer`. For each request the function gets an incoming message and a response to fill. It [owns](../ownership/ownership.md) both. Set headers before writing the body. Finish the response with `end`.

```ts {file="tea.ts" prints="Tea\n"}
import {
    createServer, get, IncomingMessage, RequestOptions, ServerResponse
} from "node:http";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function serve(input: owned<IncomingMessage>,
                     output: owned<ServerResponse>): Task<void> {
    output.setHeader("content-type", "text/plain; charset=utf-8");
    if ((input.url ?? "") === "/tea") {
        await output.end("Tea");
    } else {
        output.setStatusCode(404);
        await output.end("No such item");
    }
}

export async function main(): Task<void> {
    const server = createServer(serve);
    const address = await server.listen(0, "127.0.0.1");
    try {
        let options = new RequestOptions("127.0.0.1", address.port);
        options.path = "/tea";
        const client = get(options);
        const reply = await client.response();
        const body = await text(move(reply));
        stdout().write(body + "\n");
    } catch (error) {
        await server.close();
        throw move(error);
    }
    await server.close();
}
```

On the client side `get` sends a complete GET request. `response` waits for the reply. The body can still be arriving. `text` takes the incoming stream and waits for the whole body. Read any headers you need before giving the message to `text`.

## Close after a wait

If the task stops at an `await` inside `try`, closing the task runs `finally` too. That cleanup cannot suspend again. For example, this wait in `finally` would be a second suspension.

```ts {file="close.ts" refused="CLOSE01"}
import { createServer } from "node:http";
import { schedulerWait } from "node:timers/promises";

export async function listen(): Task<void> {
    const server = createServer();
    await server.listen(0, "127.0.0.1");
    try {
        await schedulerWait(1);
    } finally {
        await server.close();
    }
}
```

```errors
await server.close();
^ CLOSE01 Cleanup reached while closing a sequence cannot suspend again.
```

In the client programs on this page, `main` waits for the exchange. A `catch` closes the server before propagating a request error. The successful path closes the server after the `try`.

## Send a body and check the status

For a POST, use `request` and end the outgoing request yourself. The following server accepts a short message and returns a receipt. A status of 201 means that it created something. Receiving an HTTP error status also gives the client a reply. Check its status before treating the body as a success.

```ts {file="receipt.ts" prints="201 Received Rice\n"}
import {
    createServer, request, IncomingMessage, RequestOptions, ServerResponse
} from "node:http";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function receive(input: owned<IncomingMessage>,
                       output: owned<ServerResponse>): Task<void> {
    const body = await text(move(input));
    output.setStatusCode(201);
    await output.write("Received ");
    await output.end(body);
}

export async function main(): Task<void> {
    const server = createServer(receive);
    const address = await server.listen(0, "127.0.0.1");
    try {
        let options = new RequestOptions("127.0.0.1", address.port);
        options.method = "POST";
        const client = request(options);
        await client.end("Rice");
        const reply = await client.response();
        const status = reply.statusCode ?? 0;
        const body = await text(move(reply));
        if (status !== 201) {
            throw new Error(body);
        }
        stdout().write(`${status} ${body}\n`);
    } catch (error) {
        await server.close();
        throw move(error);
    }
    await server.close();
}
```

These examples exchange small messages of known size. For a larger body, process one piece at a time with the [async sequence](../concurrency/async-sequences.md) in the [web server project](../projects/server.md).
