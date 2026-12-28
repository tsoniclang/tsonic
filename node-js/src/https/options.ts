import type { Headers } from "../http";
import { checkPort } from "../net/addresses";
import type { SecureContext } from "../tls";
import { checkVersion } from "../tls/options";
import type { Agent } from "../https";

export class AgentOptions {
    keepAlive: boolean | null;
    keepAliveMsecs: uint32 | null;
    maxSockets: uint32 | null;
    maxTotalSockets: uint32 | null;
    maxFreeSockets: uint32 | null;
    timeout: uint32 | null;
    scheduling: string | null;
    ca: string | null;
    cert: string | null;
    key: string | null;
    passphrase: string | null;
    servername: string | null;
    rejectUnauthorized: boolean | null;
    pfx: string | uint8[] | null;
    ciphers: string | null;
    sigalgs: string | null;
    ecdhCurve: string | null;

    constructor() {
        this.keepAlive = null;
        this.keepAliveMsecs = null;
        this.maxSockets = null;
        this.maxTotalSockets = null;
        this.maxFreeSockets = null;
        this.timeout = null;
        this.scheduling = null;
        this.ca = null;
        this.cert = null;
        this.key = null;
        this.passphrase = null;
        this.servername = null;
        this.rejectUnauthorized = null;
        this.pfx = null;
        this.ciphers = null;
        this.sigalgs = null;
        this.ecdhCurve = null;
    }
}

export class ServerOptions {
    key: string | null;
    cert: string | null;
    pfx: string | uint8[] | null;
    ca: string | null;
    passphrase: string | null;
    requestCert: boolean | null;
    rejectUnauthorized: boolean | null;
    minVersion: string | null;
    maxVersion: string | null;
    ciphers: string | null;
    sigalgs: string | null;
    ecdhCurve: string | null;
    secureProtocol: string | null;
    alpnProtocols: string[] | null;
    ticketKeys: uint8[] | null;
    sniCallback: ((servername: string) => SecureContext | null) | null;
    alpnCallback: ((servername: string, protocols: string[]) => string | null) | null;
    keepAliveTimeout: uint32 | null;
    headersTimeout: uint32 | null;
    requestTimeout: uint32 | null;
    maxHeadersCount: uint32 | null;
    maxRequestsPerSocket: uint32 | null;

    constructor() {
        this.key = null;
        this.cert = null;
        this.pfx = null;
        this.ca = null;
        this.passphrase = null;
        this.requestCert = null;
        this.rejectUnauthorized = null;
        this.minVersion = null;
        this.maxVersion = null;
        this.ciphers = null;
        this.sigalgs = null;
        this.ecdhCurve = null;
        this.secureProtocol = null;
        this.alpnProtocols = null;
        this.ticketKeys = null;
        this.sniCallback = null;
        this.alpnCallback = null;
        this.keepAliveTimeout = null;
        this.headersTimeout = null;
        this.requestTimeout = null;
        this.maxHeadersCount = null;
        this.maxRequestsPerSocket = null;
    }

    constructor(key: owned<string>, cert: owned<string>) {
        this.key = key;
        this.cert = cert;
        this.pfx = null;
        this.ca = null;
        this.passphrase = null;
        this.requestCert = null;
        this.rejectUnauthorized = null;
        this.minVersion = null;
        this.maxVersion = null;
        this.ciphers = null;
        this.sigalgs = null;
        this.ecdhCurve = null;
        this.secureProtocol = null;
        this.alpnProtocols = null;
        this.ticketKeys = null;
        this.sniCallback = null;
        this.alpnCallback = null;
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
    path: string | null;
    method: string | null;
    headers: Headers | null;
    timeout: uint32 | null;
    setHost: boolean | null;
    ca: string | null;
    cert: string | null;
    key: string | null;
    pfx: string | uint8[] | null;
    passphrase: string | null;
    ciphers: string | null;
    sigalgs: string | null;
    ecdhCurve: string | null;
    secureProtocol: string | null;
    servername: string | null;
    rejectUnauthorized: boolean | null;
    minVersion: string | null;
    maxVersion: string | null;
    alpnProtocols: string[] | null;

    constructor(hostname: string, port: uint32) {
        checkPort(port);
        this.agent = null;
        this.hostname = hostname;
        this.port = port;
        this.path = null;
        this.method = null;
        this.headers = null;
        this.timeout = null;
        this.setHost = null;
        this.ca = null;
        this.cert = null;
        this.key = null;
        this.pfx = null;
        this.passphrase = null;
        this.ciphers = null;
        this.sigalgs = null;
        this.ecdhCurve = null;
        this.secureProtocol = null;
        this.servername = null;
        this.rejectUnauthorized = null;
        this.minVersion = null;
        this.maxVersion = null;
        this.alpnProtocols = null;
    }
}

export function validateHttpsServerOptions(options: ServerOptions): void {
    checkVersion(options.minVersion, "minVersion");
    checkVersion(options.maxVersion, "maxVersion");
}
