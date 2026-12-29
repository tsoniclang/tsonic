import type { NativeAgent } from "./handles-host.js";

export interface HostAgentOptions {
    keepAlive: boolean | null;
    keepAliveMsecs: number | null;
    maxSockets: number | null;
    maxTotalSockets: number | null;
    maxFreeSockets: number | null;
    timeout: number | null;
    scheduling: string | null;
}

export declare function createAgent(options: HostAgentOptions): NativeAgent;
