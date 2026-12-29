import {
    ServerPlatform,
    SessionPlatform,
    StreamPlatform
} from "./handles-host.js";
export {
    ServerHandle,
    ServerPlatform,
    SessionPlatform,
    StreamPlatform
} from "./handles-host.js";
import type { ListenerGroup } from "../events/transport";

export function setServerTimeout(server: ServerPlatform, milliseconds: uint32): void {
    server.setTimeout(float64(milliseconds));
}
export function setSessionTimeout(session: SessionPlatform, milliseconds: uint32): void {
    session.setTimeout(float64(milliseconds));
}

export function destroySession(session: SessionPlatform): void {
    if (!session.destroyed()) {session.destroy();}
}

export function destroyStream(stream: StreamPlatform): void {
    if (!stream.destroyed()) {stream.destroy();}
}
