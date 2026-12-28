import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { Session } from "./session";
import type { NativeEvent } from "./events";
export { NativeEvent, eventKind, eventStream, eventCode, eventBytes, eventFields } from "./events";

export class NativeSession implements Copyable {
    readonly state: Shared<Mutex<Session>>;

    constructor(server: boolean, maximum: uint32, limit: uint32) {
        this.state = new Shared<Mutex<Session>>(new Mutex<Session>(new Session(server, maximum, limit)));
    }
}

export function nativeSession(server: boolean, maximum: uint32, limit: uint32): NativeSession {
    return new NativeSession(server, maximum, limit);
}

export function nativeSubmit(session: NativeSession, settings: Slice<uint32>): void {
    using guard = session.state.value.lock();
    guard.value.submit(settings);
}

export function nativeSettings(session: NativeSession, peer: boolean): uint32[] {
    using guard = session.state.value.lock();
    return guard.value.settings(peer);
}

export function nativeFeed(session: NativeSession, bytes: Slice<uint8>): void {
    using guard = session.state.value.lock();
    guard.value.feed(bytes);
}

export function nativeOutput(session: NativeSession): uint8[] {
    using guard = session.state.value.lock();
    return guard.value.output();
}

export function nativeNext(session: NativeSession): NativeEvent | null {
    using guard = session.state.value.lock();
    return guard.value.next();
}

export function nativeHeaders(session: NativeSession, stream: int32, fields: Slice<string>, ending: boolean, exclusive: boolean): uint32 {
    using guard = session.state.value.lock();
    return guard.value.headers(stream, fields, ending, exclusive);
}

export function nativeData(session: NativeSession, stream: uint32, bytes: owned<uint8[]>, ending: boolean): void {
    using guard = session.state.value.lock();
    guard.value.write(stream, move(bytes), ending);
}

export function nativeConsume(session: NativeSession, stream: uint32, count: uint32): void {
    using guard = session.state.value.lock();
    guard.value.consume(stream, count);
}

export function nativeReset(session: NativeSession, stream: uint32, code: uint32): void {
    using guard = session.state.value.lock();
    guard.value.reset(stream, code);
}

export function nativePing(session: NativeSession, bytes: Slice<uint8>): void {
    using guard = session.state.value.lock();
    guard.value.ping(bytes);
}

export function nativeGoaway(session: NativeSession): void {
    using guard = session.state.value.lock();
    guard.value.goaway();
}
