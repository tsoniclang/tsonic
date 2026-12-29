import type { ListenerGroup } from "../events/transport-host.js";

export declare class ServerPlatform {
    setTimeout(milliseconds: number): void;
    private constructor();
    private readonly identity: never;
}
export declare class SessionPlatform {
    setTimeout(milliseconds: number): void;
    readonly destroyed: boolean;
    destroy(): void;
    private constructor();
    private readonly identity: never;
}
export declare class StreamPlatform {
    setTimeout(milliseconds: number): void;
    readonly destroyed: boolean;
    destroy(): void;
    readonly closed: boolean;
    close(code: number): void;
    private constructor();
    private readonly identity: never;
}
export declare class ServerHandle {
    holdListeners(): ListenerGroup;
    constructor(server: ServerPlatform);
    native(): ServerPlatform;
    isOpen(): boolean;
    wasClosed(): boolean;
}
