import { stdout } from "node:process";
import { text } from "node:stream/consumers";
import { Headers, IncomingMessage, RequestOptions, ServerResponse, createServer, request } from "node:http";

function expectText(actual: string | null, expected: string | null, label: string): void {
    if (actual === null) {
        if (expected !== null) throw new Error(label);
        return;
    }
    if (expected === null) throw new Error(label);
    if (actual !== expected) throw new Error(label);
}

function expectList(actual: string[], expected: string[]): void {
    if (actual.len() !== expected.len()) throw new Error("header count");
    for (let i: uint32 = 0; i < actual.len(); i += 1) {
        if (actual[i] !== expected[i]) throw new Error("header value");
    }
}

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    expectList(input.headers.getValues("x-mixed"), ["first", "second", "third"]);
    expectList(input.headers.getValues("x-keep"), ["k1", "k2"]);
    expectText(input.headers.get("x-remove"), null, "removed header delivered");
    await output.end("done");
}

function copiedHeaderValues(): void {
    let headers = new Headers();
    let dup: string[] = [];
    dup.push("d");
    dup.push("d");
    headers.setValues("X-Dup", dup);
    dup.push("ignored");
    let dupExpected: string[] = [];
    dupExpected.push("d");
    dupExpected.push("d");
    expectList(headers.getValues("x-DUP"), dupExpected);
    let leakedHeaders = headers.getValues("X-dup");
    expectList(leakedHeaders, dupExpected);
    leakedHeaders.push("bad");
    expectList(headers.getValues("x-dup"), dupExpected);
}

export async function main(): Task<void> {
    copiedHeaderValues();

    const server = createServer(respond);
    const address = await server.listen(0, "127.0.0.1");
    if (address.port === 0) throw new Error("ephemeral port");
    let options = new RequestOptions("127.0.0.1", address.port);
    let req = request(options);

    let mixed: string[] = [];
    mixed.push("first");
    mixed.push("second");
    req.setHeaderValues("X-Mixed", mixed);
    mixed.push("ignored");
    req.appendHeader("x-mixed", "third");
    let expectedMixed: string[] = [];
    expectedMixed.push("first");
    expectedMixed.push("second");
    expectedMixed.push("third");
    expectList(req.getHeaderValues("x-MIXED"), expectedMixed);
    expectText(req.getHeader("x-mIxEd"), "first", "getHeader mixed");

    let exposed = req.getHeaderValues("X-Mixed");
    expectList(exposed, expectedMixed);
    exposed.push("bad");
    expectList(req.getHeaderValues("x-mixed"), expectedMixed);

    req.setHeader("X-Single", "alpha");
    expectText(req.getHeader("x-single"), "alpha", "setHeader");
    let single: string[] = [];
    single.push("alpha");
    expectList(req.getHeaderValues("X-SINGLE"), single);

    let keep: string[] = [];
    keep.push("k1");
    keep.push("k2");
    req.setHeaderValues("X-Keep", keep);
    req.setHeader("X-Remove", "drop");
    expectText(req.getHeader("x-remove"), "drop", "before remove");
    req.removeHeader("x-remove");
    expectText(req.getHeader("X-REMOVE"), null, "removeHeader first");
    let none: string[] = [];
    expectList(req.getHeaderValues("x-remove"), none);
    expectList(req.getHeaderValues("x-keep"), keep);

    await req.end();
    const response = await req.response();
    const body = await text(move(response));
    expectText(body, "done", "response body");
    await server.close();
    stdout().write("net http-header-values ok\n");
}
