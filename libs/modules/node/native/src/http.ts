import { Map } from "common:collections";
import { Rc } from "common:rc";
import { Clone, Copy } from "lang:capabilities";
import { AgentSlot } from "./http/handles";
import { Manager, defaultManager } from "common:network/agent";
import { createAgent } from "./http/pool";
import { methods, statuses } from "./http/tables";
import { validateHeaderNameStrict, validateHeaderValueText } from "./http/headers";

export class AgentOptions implements Copy {
    keepAlive: boolean | null;
    keepAliveMsecs: uint32 | null;
    maxSockets: uint32 | null;
    maxTotalSockets: uint32 | null;
    maxFreeSockets: uint32 | null;
    timeout: uint32 | null;
    scheduling: string | null;

    constructor() {
        this.keepAlive = null;
        this.keepAliveMsecs = null;
        this.maxSockets = null;
        this.maxTotalSockets = null;
        this.maxFreeSockets = null;
        this.timeout = null;
        this.scheduling = null;
    }
}

export class Agent implements Clone {
    private readonly pool: Rc<Manager>;

    constructor() {
        this.pool = createAgent(new AgentOptions());
    }
    constructor(options: AgentOptions) {
        this.pool = createAgent(options);
    }
    constructor(slot: AgentSlot) {
        this.pool = slot.value.clone();
    }
    select(slot: mut<AgentSlot>): void {
        slot.value = this.pool.clone();
    }
    destroy(): void {
        this.pool.value.destroy();
    }
}

export function globalAgent(): Agent {
    return new Agent(new AgentSlot(defaultManager()));
}
export function METHODS(): string[] {
    return methods();
}
export function STATUS_CODES(): Map<uint32, string> {
    return statuses();
}

export { Headers } from "./http/headers";
export { ServerOptions, RequestOptions } from "./http/options";
export { IncomingMessage } from "./http/incoming";
export { ServerResponse } from "./http/response";
export { ClientRequest, request, get } from "./http/client";
export { Server, createServer } from "./http/server";

export function validateHeaderName(name: string): void {
    validateHeaderNameStrict(name);
}
export function validateHeaderValue(name: string, value: string): void {
    validateHeaderValueText(name, value);
}
