import { trackCompletion } from "../events/transport.mjs";
import {
    METHODS as NodeMETHODS,
    STATUS_CODES as NodeSTATUS_CODES,
    createServer as nodeCreateServer,
    request as nodeRequest,
} from "http";
import { coded, headerObject, headerRecord } from "./base-native.mjs";

export function methodsNative() {
    return NodeMETHODS.slice();
}

export function statusCodesNative() {
    return Object.entries(NodeSTATUS_CODES).map(([code, message]) => ({ code: Number(code), message }));
}

export function createServerNative(keepAliveTimeout, headersTimeout, requestTimeout) {
    try {
        const options = {};
        if (keepAliveTimeout !== null) {
            options.keepAliveTimeout = keepAliveTimeout;
        }
        if (headersTimeout !== null) {
            options.headersTimeout = headersTimeout;
        }
        if (requestTimeout !== null) {
            options.requestTimeout = requestTimeout;
        }
        return nodeCreateServer(options);
    } catch (error) {
        throw coded(error);
    }
}

export function createRequestNative(fields, headerNames, headerValues, agent) {
    const { hostname, port, protocol, path, method, timeout, setHost } = fields;
    try {
        const options = { hostname: hostname, port: port };
        if (protocol !== null) {
            options.protocol = protocol;
        }
        if (path !== null) {
            options.path = path;
        }
        if (method !== null) {
            options.method = method;
        }
        if (headerNames.length > 0) {
            options.headers = headerObject(headerNames, headerValues);
        }
        if (timeout !== null) {
            options.timeout = timeout;
        }
        if (setHost !== null) {
            options.setHost = setHost;
        }
        options.agent = agent;
        return nodeRequest(options);
    } catch (error) {
        throw coded(error);
    }
}

export function requestUrlNative(url, method) {
    try {
        if (method === null) {
            return nodeRequest(url);
        }
        return nodeRequest(url, { method: method });
    } catch (error) {
        throw coded(error);
    }
}

export function setOutgoingHeader(message, name, values) {
    message.setHeader(name, values.length === 1 ? values[0] : values.slice());
}

export function appendOutgoingHeader(message, name, value) {
    message.appendHeader(name, value);
}

export function removeOutgoingHeader(message, name) {
    message.removeHeader(name);
}

export function outgoingHeaderValues(message, name) {
    const value = message.getHeader(name);
    if (value === undefined) {
        return [];
    }
    if (Array.isArray(value)) {
        return value.slice();
    }
    return [String(value)];
}

export function writeHead(response, statusCode, names, values) {
    try {
        if (names.length === 0) {
            response.writeHead(statusCode);
        } else {
            response.writeHead(statusCode, headerObject(names, values));
        }
    } catch (error) {
        throw coded(error);
    }
}

export function writeEarlyHints(response, names, values) {
    try {
        response.writeEarlyHints(headerObject(names, values));
    } catch (error) {
        throw coded(error);
    }
}

export function addTrailers(message, names, values) {
    message.addTrailers(headerObject(names, values));
}

export function headerNames(message, trailers) {
    const record = headerRecord(message, trailers);
    return Object.keys(record);
}

export function headerValues(message, trailers, name) {
    return headerRecord(message, trailers)[name].slice();
}

export function readIncomingFields(message) {
    return {
        method: typeof message.method === "string" ? message.method : null,
        url: message.url,
        statusCode: typeof message.statusCode === "number" ? message.statusCode : null,
        statusMessage: typeof message.statusMessage === "string" ? message.statusMessage : null,
        httpVersion: message.httpVersion,
        complete: message.complete === true,
        aborted: message.aborted === true,
    };
}

export function readOutgoingFields(message) {
    return {
        headersSent: message.headersSent === true,
        writableEnded: message.writableEnded === true,
    };
}

export function responseStatusCode(response) {
    return response.statusCode;
}

export function setResponseStatusCode(response, value) {
    response.statusCode = value;
}

export function readServerFields(server) {
    return {
        keepAliveTimeout: server.keepAliveTimeout,
        headersTimeout: server.headersTimeout,
        requestTimeout: server.requestTimeout,
        timeout: server.timeout,
        maxHeadersCount: typeof server.maxHeadersCount === "number" ? server.maxHeadersCount : 0,
        maxRequestsPerSocket: typeof server.maxRequestsPerSocket === "number" ? server.maxRequestsPerSocket : 0,
    };
}

export { serverAddressFields } from "../net/host.js";

export function setServerKeepAliveTimeout(server, value) {
    server.keepAliveTimeout = value;
}

export function setServerHeadersTimeout(server, value) {
    server.headersTimeout = value;
}

export function setServerRequestTimeout(server, value) {
    server.requestTimeout = value;
}

export function setServerTimeout(server, value) {
    server.timeout = value;
}

export function setServerMaxHeadersCount(server, value) {
    server.maxHeadersCount = value;
}

export function setServerMaxRequestsPerSocket(server, value) {
    server.maxRequestsPerSocket = value;
}

export { listenServer, closeServer } from "../net/host.js";

export function guardServer(server) {
    server.on("error", () => {});
}

export function guardResponse(response) {
    trackCompletion(response, true);
    response.on("error", () => {});
}

function emitError(target, error) {
    try {
        target.emit("error", coded(error));
    } catch {}
}

export { emitError as emitServerError, emitError as emitRequestError };

function destroyStream(stream) {
    if (!stream.destroyed) {
        stream.destroy();
    }
}

export function destroyIncoming(message) {
    destroyStream(message);
}

export function finishFailedRequest(response) {
    if (response.destroyed || response.writableEnded) {
        return;
    }
    if (!response.headersSent) {
        try {
            for (const name of response.getHeaderNames()) {
                response.removeHeader(name);
            }
            response.writeHead(500, { Connection: "close", "Content-Length": "0" });
            response.end();
            return;
        } catch {
            // Failure after the client closed leaves only the stream to release.
        }
    }
    destroyStream(response);
}

export function destroyResponse(response) {
    destroyStream(response);
}

export function destroyRequest(request) {
    destroyStream(request);
}

export function destroyDuplex(socket) {
    destroyStream(socket);
}

export function abortRequest(request) {
    if (request.destroyed || request.aborted) {
        return false;
    }
    request.abort();
    return true;
}
