import type { Agent } from "../http";
import { checkPort } from "../net/addresses";
import { Headers } from "./headers";

export class ServerOptions {
    keepAliveTimeout: uint32 | null;
    headersTimeout: uint32 | null;
    requestTimeout: uint32 | null;
    maxHeadersCount: uint32 | null;
    maxRequestsPerSocket: uint32 | null;

    constructor() {
        this.keepAliveTimeout = null;
        this.headersTimeout = null;
        this.requestTimeout = null;
        this.maxHeadersCount = null;
        this.maxRequestsPerSocket = null;
    }
}

export class RequestOptions {
    agent: Agent | null;
    hostname: string;
    port: uint32;
    protocol: string | null;
    path: string | null;
    method: string | null;
    headers: Headers | null;
    timeout: uint32 | null;
    setHost: boolean | null;

    constructor(hostname: string, port: uint32) {
        checkPort(port);
        this.agent = null;
        this.hostname = hostname;
        this.port = port;
        this.protocol = null;
        this.path = null;
        this.method = null;
        this.headers = null;
        this.timeout = null;
        this.setHost = null;
    }
}
