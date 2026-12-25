---
title: "A local HTTP server"
description: "Accept a request, send a response and read it in a client. Run both ends in the same program."
spec: ["lld/16-our-libraries.md", "lld/09-concurrency.md", "lld/15-iteration-and-async.md", "lld/03-ownership.md"]
---

## Open and close a port

The [Node library](../modules/packages.md) supplies both ends of an HTTP exchange. An HTTP server listens at an address and a port number. The address `127.0.0.1` accepts connections from this machine only. Request port `0` to let the system choose a free port. The result of `listen` gives the actual number.

```ts {file="listen.ts" prints="Listening\n"}
import { createServer } from "node:http";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const server = createServer();
    const address = await server.listen(0, "127.0.0.1");
    try {
        if (address.port > 0) stdout().write("Listening\n");
    } finally {
        await server.close();
    }
}
```

Both `listen` and `close` give [tasks](../concurrency/async.md). Here the `try` body does no waiting. The [finally block](../errors/finally.md) can wait for the close.

## Serve requests until stopped

Save this as `src/main.ts` in a [program](../modules/programs.md). The server listens on port 8080, so choose a machine where that port is free. An open server keeps Node running after `main` returns.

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
}
```

Start the server in one terminal.

```sh
npx tsonic-js build
node out/js/start.mjs
```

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
import { createServer, get, IncomingMessage, RequestOptions, ServerResponse } from "node:http";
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
import { createServer, request, IncomingMessage, RequestOptions, ServerResponse } from "node:http";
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
        if (status !== 201) throw new Error(body);
        stdout().write(`${status} ${body}\n`);
    } catch (error) {
        await server.close();
        throw move(error);
    }
    await server.close();
}
```

These examples exchange small messages of known size. For a larger body, process one piece at a time with the [async sequence](../concurrency/async-sequences.md) in the [web server project](../projects/server.md).

## HTTP and network modules

Each name appears once per module. See also [files and streams](files.md) and [processes and utilities](process.md). Follow the [Node signatures](https://github.com/tsoniclang/node-js/blob/main/docs/scope.md) for overloads and members.

| Module | Names |
| --- | --- |
| `node:http` | `Agent`, `AgentOptions`, `ClientRequest`, `createServer`, `get`, `globalAgent`, `Headers`, `IncomingMessage`, `METHODS`, `request` |
| `node:http` | `RequestOptions`, `Server`, `ServerOptions`, `ServerResponse`, `STATUS_CODES`, `validateHeaderName`, `validateHeaderValue` |
| `node:https` | `Agent`, `AgentOptions`, `createServer`, `get`, `globalAgent`, `METHODS`, `request`, `RequestOptions`, `Server`, `ServerOptions` |
| `node:https` | `STATUS_CODES` |
| `node:http2` | `ClientHttp2Session`, `ClientHttp2Stream`, `ClientSessionOptions`, `ClientSessionRequestOptions`, `connect`, `createSecureServer`, `createServer`, `SecureServer`, `SecureServerOptions`, `Server` |
| `node:http2` | `ServerHttp2Session`, `ServerHttp2Stream`, `ServerOptions`, `Settings` |
| `node:url` | `domainToASCII`, `domainToUnicode`, `fileURLToPath`, `format`, `HttpUrlOptions`, `LegacyUrl`, `parse`, `pathToFileURL`, `QueryEntry`, `resolve` |
| `node:url` | `URL`, `URLSearchParams`, `urlToHttpOptions` |
| `node:querystring` | `escape`, `parse`, `ParseOptions`, `QueryEntry`, `QueryString`, `stringify`, `StringifyOptions`, `unescape` |
| `node:dns` | `AnyAaaaRecord`, `AnyARecord`, `AnyCaaRecord`, `AnyCnameRecord`, `AnyMxRecord`, `AnyNaptrRecord`, `AnyNsRecord`, `AnyPtrRecord`, `AnyRecord`, `AnySoaRecord` |
| `node:dns` | `AnySrvRecord`, `AnyTlsaRecord`, `AnyTxtRecord`, `CaaRecord`, `getDefaultResultOrder`, `getServers`, `lookup`, `LookupAddress`, `lookupAll`, `LookupOptions` |
| `node:dns` | `lookupService`, `LookupServiceResult`, `MxRecord`, `NaptrRecord`, `resolve4`, `resolve6`, `resolveAny`, `resolveCaa`, `resolveCname`, `resolveMx` |
| `node:dns` | `resolveNaptr`, `resolveNs`, `resolvePtr`, `Resolver`, `ResolverOptions`, `resolveSoa`, `resolveSrv`, `resolveTlsa`, `resolveTxt`, `reverse` |
| `node:dns` | `setDefaultResultOrder`, `setServers`, `SoaRecord`, `SrvRecord`, `TlsaRecord` |
| `node:dns/promises` | Same names as `node:dns`. |
| `node:net` | `AddressInfo`, `BlockList`, `connect`, `ConnectOptions`, `connectPath`, `createConnection`, `createServer`, `getDefaultAutoSelectFamily`, `getDefaultAutoSelectFamilyAttemptTimeout`, `isIP` |
| `node:net` | `isIPv4`, `isIPv6`, `Server`, `ServerOptions`, `setDefaultAutoSelectFamily`, `setDefaultAutoSelectFamilyAttemptTimeout`, `Socket`, `SocketAddress` |
| `node:dgram` | `createSocket`, `RemoteInfo`, `Socket`, `SocketOptions` |
| `node:tls` | `checkServerIdentity`, `connect`, `ConnectOptions`, `createSecureContext`, `createServer`, `DEFAULT_MAX_VERSION`, `DEFAULT_MIN_VERSION`, `getCiphers`, `PeerCertificate`, `SecureContext` |
| `node:tls` | `SecureContextOptions`, `Server`, `ServerOptions`, `TLSSocket` |
