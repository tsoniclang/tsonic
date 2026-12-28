import { emitError, watchSource } from "../events/transport";
import { SocketHandle } from "../net/socket";
import { tlsAlpn } from "../network/tls";
import { prematureCloseMessage } from "../stream/state";
import { nativeFeed, nativeOutput } from "./engine";
import { SessionPlatform, destroySession, setSessionTimeout } from "./handles";
import { accepted, drain } from "./delivery";

export function checkTransport(socket: SocketHandle): void {
    const wire = socket.wire();
    const secure = wire.value.connection.session();
    if (secure !== null && tlsAlpn(secure) !== "h2") {
        throw new Error("ERR_HTTP2_SESSION_ERROR: ALPN did not select h2");
    }
}

function fail(owner: SessionPlatform, error: Error): void {
    if (owner.value.closed.load()) return;
    {
        using guard = owner.value.failure.lock();
        guard.value = copy(error.message);
    }
    try {
        emitError(owner.value.errors, error);
        const registry = copy(owner.value.registry);
        if (registry !== null) emitError(registry.value.failures, error);
    } finally {
        destroySession(owner);
    }
}

async function receive(owner: owned<SessionPlatform>): Task<void> {
    try {
        while (!owner.value.closed.load()) {
            const bytes = await owner.value.socket.readUntilClosed();
            if (owner.value.closed.load()) return;
            if (bytes === null) {
                if (!owner.value.ready.load() || !owner.value.idle()) throw new Error(prematureCloseMessage());
                destroySession(owner);
                return;
            }
            nativeFeed(owner.value.engine, bytes);
            owner.value.deadline.touch();
            drain(owner);
            // SETTINGS, PING, WINDOW_UPDATE and other frames can unblock the writer.
            owner.value.output.wake();
        }
    } catch (error) { fail(owner, error); }
}

async function send(owner: owned<SessionPlatform>): Task<void> {
    try {
        while (!owner.value.closed.load()) {
            const bytes = nativeOutput(owner.value.engine);
            if (bytes.count > 0) {
                await owner.value.socket.send(move(bytes), false);
                owner.value.deadline.touch();
                drain(owner);
            } else {
                // A close listener inside drain may submit another stream.
                const wait = owner.value.output.next();
                drain(owner);
                if (owner.value.sent.load() && owner.value.idle()) {
                    await owner.value.socket.send(null, true);
                    destroySession(owner);
                    return;
                }
                if (!owner.value.closed.load()) await move(wait);
            }
        }
    } catch (error) { fail(owner, error); }
}

export function start(owner: SessionPlatform): void {
    const registry = copy(owner.value.registry);
    if (registry !== null) {
        setSessionTimeout(owner, registry.value.delay.load());
        accepted(owner, registry);
    }
    if (owner.value.closed.load()) return;
    watchSource(receive(copy(owner)));
    if (!owner.value.closed.load()) watchSource(send(copy(owner)));
}

export async function handshake(owner: owned<SessionPlatform>): Task<void> {
    let ready = false;
    try {
        start(owner);
        while (!owner.value.closed.load() && !owner.value.ready.load()) await owner.value.changed.next();
        owner.value.check();
        if (owner.value.closed.load()) throw new Error(prematureCloseMessage());
        ready = true;
    } finally {
        if (!ready) destroySession(owner);
    }
}
