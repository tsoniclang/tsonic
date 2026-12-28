import type { ListenerGroup } from "../events/transport";
export declare class ServerPlatform implements ImplicitlyCopyable {}
export declare class SessionPlatform implements ImplicitlyCopyable {}
export declare class StreamPlatform implements ImplicitlyCopyable {}

export declare function setServerTimeout(server: ServerPlatform, milliseconds: uint32): void;
export declare function setSessionTimeout(session: SessionPlatform, milliseconds: uint32): void;
export declare function destroySession(session: SessionPlatform): void;
export declare function destroyStream(stream: StreamPlatform): void;

export declare class ServerHandle implements ImplicitlyCopyable {
    holdListeners(): ListenerGroup;
    constructor(server: ServerPlatform);
    native(): ServerPlatform;
    isOpen(): boolean;
    wasClosed(): boolean;
}
