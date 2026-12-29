import { uint32From } from "common:numbers/exact";
import {
    HostRequestFlags,
    HostSettingsSnapshot_Object,
    localSettings as jsLocalSettings,
    onSessionClose,
    onSessionError,
    onSessionGoaway as jsOnSessionGoaway,
    onSessionSettings as jsOnSessionSettings,
    onSessionTimeout,
    remoteSettings as jsRemoteSettings,
    requestStream as jsRequestStream,
    sendPing as jsSendPing,
} from "./session-host.js";
export { closeSession, guardSession } from "./session-host.js";
import { EventSubscription } from "../events";
import { SessionPlatform, StreamPlatform } from "./handles";
import { SettingsSnapshot } from "./options";

type RequestFlags = {
    endStream: boolean | null;
    exclusive: boolean | null;
    waitForTrailers: boolean | null;
};

export function sendPing(session: SessionPlatform, payload: owned<uint8[] | null>): Task<void> {
    if (payload === null) {
        return jsSendPing(session);
    }
    return jsSendPing(session, payload);
}
export function localSettings(session: SessionPlatform): SettingsSnapshot {
    return readSettingsSnapshot(jsLocalSettings(session));
}
export function remoteSettings(session: SessionPlatform): SettingsSnapshot {
    return readSettingsSnapshot(jsRemoteSettings(session));
}
export function requestStream(
    session: SessionPlatform,
    names: string[],
    values: string[][],
    fields: RequestFlags,
): StreamPlatform {
    return jsRequestStream(session, names, values, sendRequestFlags(fields));
}
function onSessionSettings(
    session: SessionPlatform,
    sink: owned<(settings: SettingsSnapshot) => void>,
): origins<() => void, sink> {
    const stored = move(sink);
    return jsOnSessionSettings(
        session,
        move(settings => stored(readSettingsSnapshot(settings))),
    );
}
function onSessionGoaway(
    session: SessionPlatform,
    sink: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>,
): origins<() => void, sink> {
    const stored = move(sink);
    return jsOnSessionGoaway(
        session,
        move((errorCode, lastStreamID, opaqueData) =>
            stored(uint32From(errorCode), uint32From(lastStreamID), [...opaqueData]),
        ),
    );
}

export function subscribeSessionSettings(
    session: SessionPlatform,
    sink: owned<(settings: SettingsSnapshot) => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionSettings(session, move(sink)));
}

export function subscribeSessionGoaway(
    session: SessionPlatform,
    sink: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionGoaway(session, move(sink)));
}

export function subscribeSessionTimeout(
    session: SessionPlatform,
    sink: owned<() => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionTimeout(session, move(sink)));
}

export function subscribeSessionError(
    session: SessionPlatform,
    sink: owned<(error: Error) => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionError(session, move(sink)));
}

export function subscribeSessionClose(
    session: SessionPlatform,
    sink: owned<() => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onSessionClose(session, move(sink)));
}

function readUint32OrNull(item: float64 | null): uint32 | null {
    if (item === null) {
        return null;
    }
    return uint32From(item);
}

function readSettingsSnapshot(item: HostSettingsSnapshot_Object): SettingsSnapshot {
    return {
        headerTableSize: readUint32OrNull(item.headerTableSize()),
        enablePush: item.enablePush(),
        maxConcurrentStreams: readUint32OrNull(item.maxConcurrentStreams()),
        initialWindowSize: readUint32OrNull(item.initialWindowSize()),
        maxFrameSize: readUint32OrNull(item.maxFrameSize()),
        maxHeaderListSize: readUint32OrNull(item.maxHeaderListSize()),
    };
}

function sendRequestFlags(item: RequestFlags): HostRequestFlags {
    return new HostRequestFlags(item.endStream, item.exclusive, item.waitForTrailers);
}
