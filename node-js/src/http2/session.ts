import { EventSubscription } from "../events";
import { SessionPlatform, StreamPlatform } from "./handles";
import { SettingsSnapshot } from "./options";

type RequestFlags = {
    endStream: boolean | null,
    exclusive: boolean | null,
    waitForTrailers: boolean | null
};
export declare function guardSession(session: SessionPlatform): void;
export declare function closeSession(session: SessionPlatform): Task<void>;
export declare function sendPing(session: SessionPlatform, payload: owned<uint8[] | null>): Task<void>;
export declare function localSettings(session: SessionPlatform): SettingsSnapshot;
export declare function remoteSettings(session: SessionPlatform): SettingsSnapshot;
export declare function requestStream(session: SessionPlatform, names: string[], values: string[][], fields: RequestFlags): StreamPlatform;
declare function onSessionSettings(
    session: SessionPlatform,
    sink: owned<(settings: SettingsSnapshot) => void>
): origins<() => void, sink>;
declare function onSessionGoaway(
    session: SessionPlatform,
    sink: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>
): origins<() => void, sink>;
declare function onSessionTimeout(session: SessionPlatform, sink: owned<() => void>): origins<() => void, sink>;
declare function onSessionError(session: SessionPlatform, sink: owned<(error: Error) => void>): origins<() => void, sink>;
declare function onSessionClose(session: SessionPlatform, sink: owned<() => void>): origins<() => void, sink>;

export function subscribeSessionSettings(
    session: SessionPlatform,
    sink: owned<(settings: SettingsSnapshot) => void>
): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionSettings(session, move(sink)));
}

export function subscribeSessionGoaway(
    session: SessionPlatform,
    sink: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>
): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionGoaway(session, move(sink)));
}

export function subscribeSessionTimeout(session: SessionPlatform, sink: owned<() => void>): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionTimeout(session, move(sink)));
}

export function subscribeSessionError(session: SessionPlatform, sink: owned<(error: Error) => void>): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionError(session, move(sink)));
}

export function subscribeSessionClose(session: SessionPlatform, sink: owned<() => void>): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionClose(session, move(sink)));
}
