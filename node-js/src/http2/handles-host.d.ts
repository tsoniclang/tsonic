import type { ListenerGroup } from "../events/transport-host.js";

export declare class ServerPlatform {
    private constructor();
    private readonly identity: never;
}
export declare class SessionPlatform {
    private constructor();
    private readonly identity: never;
}
export declare class StreamPlatform {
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
export declare function setServerTimeout(server: ServerPlatform, milliseconds: number): void;
export declare function setSessionTimeout(session: SessionPlatform, milliseconds: number): void;
export declare function destroySession(session: SessionPlatform): void;
export declare function destroyStream(stream: StreamPlatform): void;
