import {
    Agent as NodeAgent,
    createServer as nodeCreateServer,
    globalAgent as nodeGlobalAgent,
    request as nodeRequest
} from "https";
import { coded } from "./events/transport.mjs";
import { headerObject } from "./http/base-native.mjs";
import { withServerCallbacks, buildServerOptions, buildConnectOptions, buildContextOptions } from "./tls/context.mjs";
export { setSecureContextNode, setTicketKeysNode, getTicketKeysNode, onSecureConnection } from "./tls.mjs";

export function createAgent(fields, pfx) {
    const options = buildContextOptions(fields, pfx);
    const { keepAlive, keepAliveMsecs, maxSockets, maxTotalSockets, maxFreeSockets } = fields;
    const { timeout, scheduling, servername, rejectUnauthorized } = fields;
    if (keepAlive !== null) options.keepAlive = keepAlive;
    if (keepAliveMsecs !== null) options.keepAliveMsecs = keepAliveMsecs;
    if (maxSockets !== null) options.maxSockets = maxSockets;
    if (maxTotalSockets !== null) options.maxTotalSockets = maxTotalSockets;
    if (maxFreeSockets !== null) options.maxFreeSockets = maxFreeSockets;
    if (timeout !== null) options.timeout = timeout;
    if (scheduling !== null) options.scheduling = scheduling;
    if (servername !== null) options.servername = servername;
    if (rejectUnauthorized !== null) options.rejectUnauthorized = rejectUnauthorized;
    try {
        return new NodeAgent(options);
    } catch (error) {
        throw coded(error);
    }
}

export function globalAgentNode() {
    return nodeGlobalAgent;
}

export function createServerNode(fields, select, negotiate, limits) {
    const { keepAliveTimeout, headersTimeout, requestTimeout, maxHeadersCount, maxRequestsPerSocket } = limits;
    return withServerCallbacks(select, negotiate, (sni, alpn) => {
        const options = buildServerOptions(fields, sni, alpn);
        if (keepAliveTimeout !== null) options.keepAliveTimeout = keepAliveTimeout;
        if (headersTimeout !== null) options.headersTimeout = headersTimeout;
        if (requestTimeout !== null) options.requestTimeout = requestTimeout;
        const server = nodeCreateServer(options);
        if (maxHeadersCount !== null) server.maxHeadersCount = maxHeadersCount;
        if (maxRequestsPerSocket !== null) server.maxRequestsPerSocket = maxRequestsPerSocket;
        return server;
    });
}

export { getConnectionsNative } from "./net.mjs";

export function guardServer(server) {
    server.on("tlsClientError", error => server.emit("error", coded(error)));
}

export function requestNode(fields, pfx, alpnProtocols, headers, agent) {
    const { names, values } = headers;
    try {
        const options = buildConnectOptions(fields, pfx, alpnProtocols);
        const { path, method, timeout, setHost } = fields;
        options.agent = agent;
        if (path !== null) options.path = path;
        if (method !== null) options.method = method;
        if (timeout !== null) options.timeout = timeout;
        if (setHost !== null) options.setHost = setHost;
        if (names.length) options.headers = headerObject(names, values);
        return nodeRequest(options);
    } catch (error) {
        throw coded(error);
    }
}

export function requestUrlNode(url, method) {
    try {
        if (method === null) {
            return nodeRequest(url);
        }
        return nodeRequest(url, { method: method });
    } catch (error) {
        throw coded(error);
    }
}
