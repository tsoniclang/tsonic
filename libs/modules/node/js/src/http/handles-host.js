import { trackCompletion } from "../events/transport.mjs";
export { observeSource as observeRequest } from "../events/transport.mjs";
export { observeSource as observeServer } from "../events/transport.mjs";
export { Agent as NativeAgent } from "http";
export { globalAgent as globalAgentInstance } from "http";
export * from "./messages-native.mjs";
export * from "./events-native.mjs";
export * from "./stream-native.mjs";

export { ServerHandle } from "../net/handles-host.js";

export function messageStream(message) {
    trackCompletion(message);
    return message;
}

export function duplexStream(socket) {
    return socket;
}

function outgoing(message) {
    return message;
}
export { outgoing as outgoingRequest, outgoing as outgoingResponse };
