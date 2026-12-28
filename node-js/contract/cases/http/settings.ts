import { RequestOptions, ServerOptions } from "node:http";
import { stdout } from "node:process";

function fail(message: string): void {
    throw new Error(message);
}

function checkRequestDefaults(request: RequestOptions): void {
    if (request.hostname !== "localhost") {
        fail("request.hostname default");
    }
    if (request.port !== 80) {
        fail("request.port default");
    }
    if (request.headers !== null) {
        fail("request.headers default");
    }
    if ((request.path ?? "") !== "") {
        fail("request.path default");
    }
    if ((request.protocol ?? "") !== "") {
        fail("request.protocol default");
    }
    if ((request.setHost ?? false) !== false) {
        fail("request.setHost default");
    }
    if (request.timeout !== null) {
        fail("request.timeout default");
    }
}

function checkServerDefaults(server: ServerOptions): void {
    if (server.headersTimeout !== null) {
        fail("server.headersTimeout default");
    }
    if (server.keepAliveTimeout !== null) {
        fail("server.keepAliveTimeout default");
    }
    if (server.requestTimeout !== null) {
        fail("server.requestTimeout default");
    }
    if (server.maxHeadersCount !== null) {
        fail("server.maxHeadersCount default");
    }
    if (server.maxRequestsPerSocket !== null) {
        fail("server.maxRequestsPerSocket default");
    }
}

function checkChangedRequest(request: RequestOptions, maximum: uint32): void {
    if (request.hostname !== "api.example.test") {
        fail("request.hostname changed");
    }
    if (request.port !== 8443) {
        fail("request.port changed");
    }
    if ((request.path ?? "") !== "/status") {
        fail("request.path changed");
    }
    if ((request.protocol ?? "") !== "https:") {
        fail("request.protocol changed");
    }
    if ((request.setHost ?? false) !== true) {
        fail("request.setHost changed");
    }
    if ((request.timeout ?? 0) !== maximum) {
        fail("request.timeout changed");
    }
}

function checkChangedServer(server: ServerOptions, maximum: uint32): void {
    if ((server.headersTimeout ?? 0) !== 1000) {
        fail("server.headersTimeout changed");
    }
    if ((server.keepAliveTimeout ?? 0) !== 2000) {
        fail("server.keepAliveTimeout changed");
    }
    if ((server.requestTimeout ?? 0) !== 3000) {
        fail("server.requestTimeout changed");
    }
    if ((server.maxHeadersCount ?? 0) !== 100) {
        fail("server.maxHeadersCount changed");
    }
    if ((server.maxRequestsPerSocket ?? 0) !== maximum) {
        fail("server.maxRequestsPerSocket changed");
    }
}

export function main(): void {
    const request: RequestOptions = new RequestOptions("localhost", 80);
    const server: ServerOptions = new ServerOptions();
    const maximum: uint32 = 4294967295;
    let changedRequest: RequestOptions = new RequestOptions("example.test", 8080);
    let changedServer: ServerOptions = new ServerOptions();

    checkRequestDefaults(request);
    checkServerDefaults(server);

    changedRequest.hostname = "api.example.test";
    changedRequest.port = 8443;
    changedRequest.path = "/status";
    changedRequest.protocol = "https:";
    changedRequest.setHost = true;
    changedRequest.timeout = maximum;

    changedServer.headersTimeout = 1000;
    changedServer.keepAliveTimeout = 2000;
    changedServer.requestTimeout = 3000;
    changedServer.maxHeadersCount = 100;
    changedServer.maxRequestsPerSocket = maximum;

    checkChangedRequest(changedRequest, maximum);
    checkChangedServer(changedServer, maximum);
    stdout().write("httpopts ok\n");
}
