import {
    ServerPlatform,
    SessionPlatform,
    StreamPlatform,
    setServerTimeout as jsSetServerTimeout,
    setSessionTimeout as jsSetSessionTimeout
} from "./handles-host.js";
export {
    ServerHandle,
    ServerPlatform,
    SessionPlatform,
    StreamPlatform,
    destroySession,
    destroyStream
} from "./handles-host.js";
import type { ListenerGroup } from "../events/transport";

export function setServerTimeout(server: ServerPlatform, milliseconds: uint32): void {
    jsSetServerTimeout(server, float64(milliseconds));
}
export function setSessionTimeout(session: SessionPlatform, milliseconds: uint32): void {
    jsSetSessionTimeout(session, float64(milliseconds));
}
