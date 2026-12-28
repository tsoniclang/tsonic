import { NativeAgent, AgentSlot, globalAgentInstance, methodsNative, statusCodesNative } from "./http/handles";
import { validateHeaderNameStrict, validateHeaderValueText } from "./http/headers";

export declare class AgentOptions implements ImplicitlyCopyable {
    constructor();
    keepAlive: boolean | null;
    keepAliveMsecs: uint32 | null;
    maxSockets: uint32 | null;
    maxTotalSockets: uint32 | null;
    maxFreeSockets: uint32 | null;
    timeout: uint32 | null;
    scheduling: string | null;
}

declare function createAgent(options: AgentOptions): NativeAgent;

export class Agent implements Copyable {
    private readonly nativeAgent: NativeAgent;

    constructor() { this.nativeAgent = createAgent(new AgentOptions()); }
    constructor(options: AgentOptions) { this.nativeAgent = createAgent(options); }
    constructor(slot: AgentSlot) { this.nativeAgent = slot.value; }
    select(slot: mut<AgentSlot>): void { slot.value = this.nativeAgent; }
    destroy(): void { this.nativeAgent.destroy(); }
}

export function globalAgent(): Agent { return new Agent(new AgentSlot(globalAgentInstance())); }
export function METHODS(): string[] { return methodsNative(); }

export function STATUS_CODES(): Map<uint32, string> {
    const entries = statusCodesNative();
    let result = new Map<uint32, string>();
    for (const entry of entries) result.set(entry.code, entry.message);
    return move(result);
}

export { Headers } from "./http/headers";
export { ServerOptions, RequestOptions } from "./http/options";
export { IncomingMessage } from "./http/incoming";
export { ServerResponse } from "./http/response";
export { ClientRequest, request, get } from "./http/client";
export { Server, createServer } from "./http/server";

export function validateHeaderName(name: string): void { validateHeaderNameStrict(name); }
export function validateHeaderValue(name: string, value: string): void { validateHeaderValueText(name, value); }
