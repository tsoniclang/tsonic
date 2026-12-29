import {
    closeSession,
    sendPing,
    localSettings,
    remoteSettings,
    requestStream,
    subscribeSessionSettings,
    subscribeSessionGoaway,
    subscribeSessionTimeout,
    subscribeSessionError,
    subscribeSessionClose,
} from "./session";
import { EventSubscription } from "../events";
import { Headers } from "../http/headers";
import { SessionPlatform, destroySession, setSessionTimeout } from "./handles";
import { snapshotHeaders } from "./headers";
import { ClientSessionRequestOptions, Settings, SettingsSnapshot, settingsOf } from "./options";
import { ClientHttp2Stream } from "./streams";

function settingsSink(
    handler: owned<(settings: owned<Settings>) => void>,
): origins<(settings: SettingsSnapshot) => void, handler> {
    const callback = move(handler);
    return move((record: SettingsSnapshot): void => {
        callback(settingsOf(record));
    });
}

export class ClientHttp2Session {
    private readonly handle: SessionPlatform;

    constructor(handle: owned<SessionPlatform>) {
        this.handle = move(handle);
    }

    request(headers: Headers, options: ClientSessionRequestOptions): ClientHttp2Stream {
        const snapshot = snapshotHeaders(headers);
        const native = requestStream(this.handle, snapshot.names, snapshot.values, {
            endStream: options.endStream,
            exclusive: options.exclusive,
            waitForTrailers: options.waitForTrailers,
        });
        const stream = new ClientHttp2Stream(move(native));
        if (options.timeout !== null) {
            stream.setTimeout(options.timeout);
        }
        return move(stream);
    }

    request(headers: Headers): ClientHttp2Stream {
        return this.request(headers, new ClientSessionRequestOptions());
    }

    ping(): Task<void> {
        return sendPing(this.handle, null);
    }
    ping(data: owned<uint8[]>): Task<void> {
        return sendPing(this.handle, move(data));
    }
    settings(): Settings {
        return settingsOf(localSettings(this.handle));
    }
    remoteSettings(): Settings {
        return settingsOf(remoteSettings(this.handle));
    }
    close(): Task<void> {
        return closeSession(this.handle);
    }
    destroy(): void {
        destroySession(this.handle);
    }
    setTimeout(milliseconds: uint32): void {
        setSessionTimeout(this.handle, milliseconds);
    }

    onSettings(handler: owned<(settings: owned<Settings>) => void>): origins<EventSubscription, handler> {
        const sink = settingsSink(move(handler));
        return subscribeSessionSettings(this.handle, move(sink));
    }

    onGoaway(
        handler: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>,
    ): origins<EventSubscription, handler> {
        return subscribeSessionGoaway(this.handle, move(handler));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeSessionTimeout(this.handle, move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return subscribeSessionError(this.handle, move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeSessionClose(this.handle, move(handler));
    }
}

export class ServerHttp2Session {
    private readonly handle: SessionPlatform;

    constructor(handle: owned<SessionPlatform>) {
        this.handle = move(handle);
    }

    ping(): Task<void> {
        return sendPing(this.handle, null);
    }
    ping(data: owned<uint8[]>): Task<void> {
        return sendPing(this.handle, move(data));
    }
    settings(): Settings {
        return settingsOf(localSettings(this.handle));
    }
    remoteSettings(): Settings {
        return settingsOf(remoteSettings(this.handle));
    }
    close(): Task<void> {
        return closeSession(this.handle);
    }
    destroy(): void {
        destroySession(this.handle);
    }
    setTimeout(milliseconds: uint32): void {
        setSessionTimeout(this.handle, milliseconds);
    }

    onSettings(handler: owned<(settings: owned<Settings>) => void>): origins<EventSubscription, handler> {
        const sink = settingsSink(move(handler));
        return subscribeSessionSettings(this.handle, move(sink));
    }

    onGoaway(
        handler: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>,
    ): origins<EventSubscription, handler> {
        return subscribeSessionGoaway(this.handle, move(handler));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeSessionTimeout(this.handle, move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return subscribeSessionError(this.handle, move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return subscribeSessionClose(this.handle, move(handler));
    }
}
