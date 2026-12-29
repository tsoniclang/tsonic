import { subscribeFailure, trackCompletion } from "../events/transport.mjs";
import { abortError, coded, headersToArrays, subscribe } from "./base-native.mjs";

export function onRequest(server, sink) {
    return subscribe(server, "request", sink);
}

export function onCheckContinue(server, sink) {
    return subscribe(server, "checkContinue", sink);
}

export function onCheckExpectation(server, sink) {
    return subscribe(server, "checkExpectation", sink);
}

export function onUpgrade(server, sink) {
    return subscribe(server, "upgrade", sink, (call, request, socket, head) =>
        call(request, socket, new Uint8Array(head)),
    );
}

export function onConnect(server, sink) {
    return subscribe(server, "connect", sink, (call, request, socket, head) =>
        call(request, socket, new Uint8Array(head)),
    );
}

export function onClientError(server, sink) {
    return subscribe(server, "clientError", sink, (call, error, socket) => call(coded(error), socket));
}

export function onServerError(server, sink) {
    return subscribeFailure(server, sink);
}

export function onListening(server, sink) {
    return subscribe(server, "listening", sink);
}

export function onServerTimeout(server, sink) {
    return subscribe(server, "timeout", sink);
}

export function onServerClose(server, sink) {
    return subscribe(server, "close", sink);
}

export function onMessageAborted(message, sink) {
    return subscribe(message, "aborted", sink);
}

export function onMessageTimeout(message, sink) {
    return subscribe(message, "timeout", sink);
}

export function onMessageError(message, sink) {
    return subscribe(message, "error", sink, (call, error) => call(coded(error)));
}

export function onMessageClose(message, sink) {
    return subscribe(message, "close", sink);
}

export function onResponseFinish(response, sink) {
    return subscribe(response, "finish", sink);
}

export function onResponseTimeout(response, sink) {
    return subscribe(response, "timeout", sink);
}

export function onResponseError(response, sink) {
    return subscribe(response, "error", sink, (call, error) => call(coded(error)));
}

export function onResponseClose(response, sink) {
    return subscribe(response, "close", sink);
}

export function onRequestResponse(request, sink) {
    trackCompletion(request, true, abortError);
    return subscribe(request, "response", sink);
}

export function onRequestInformation(request, sink) {
    return subscribe(request, "information", sink, (call, info) => {
        const arrays = headersToArrays(info.headers);
        call(info.statusCode, arrays.names, arrays.values);
    });
}

export function onRequestUpgrade(request, sink) {
    return subscribe(request, "upgrade", sink, (call, response, socket, head) =>
        call(response, socket, new Uint8Array(head)),
    );
}

export function onRequestTimeout(request, sink) {
    return subscribe(request, "timeout", sink);
}

export function onRequestAbort(request, sink) {
    // An abort may already be queued when close arrives.
    const detach = subscribe(request, "abort", sink, undefined, "abort");
    function closed() {
        if (!request.aborted) {
            detach();
        }
    }
    request.once("close", closed);
    return () => {
        request.removeListener("close", closed);
        detach();
    };
}

export function onRequestError(request, sink) {
    return subscribeFailure(request, sink);
}

export function onRequestClose(request, sink) {
    return subscribe(request, "close", sink);
}
