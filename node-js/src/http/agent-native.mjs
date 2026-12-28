import { Agent as NodeAgent, globalAgent as nodeGlobalAgent } from "http";
import { coded } from "./base-native.mjs";

export class AgentOptions {
    constructor() {
        return {
            keepAlive: null,
            keepAliveMsecs: null,
            maxSockets: null,
            maxTotalSockets: null,
            maxFreeSockets: null,
            timeout: null,
            scheduling: null
        };
    }
}

export function createAgent(options) {
    const nativeOptions = {};
    for (const [key, value] of Object.entries(options)) {
        if (value !== null) nativeOptions[key] = value;
    }
    try {
        return new NodeAgent(nativeOptions);
    } catch (error) {
        throw coded(error);
    }
}

export function globalAgentInstance() {
    return nodeGlobalAgent;
}
