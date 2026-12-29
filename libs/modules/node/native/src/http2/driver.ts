import { emitError } from "../events/transport";
import { prematureCloseMessage } from "../stream/state";
import { nativeFeed, nativeOutput } from "./engine";
import { SessionPlatform, destroySession, setSessionTimeout } from "./handles";
import { accepted, drain } from "./delivery";

function fail(owner: SessionPlatform, error: Error): void {
    if (owner.value.closed.load()) {
        return;
    }
    {
        let guard = owner.value.failure.lock();
        guard.value = error.message.clone();
    }
    try {
        emitError(owner.value.errors, error);
        const registry = owner.value.registry.clone();
        if (registry !== null) {
            emitError(registry.value.failures, error);
        }
    } finally {
        destroySession(owner);
    }
}

async function receive(owner: owned<SessionPlatform>): Task<void> {
    try {
        while (!owner.value.closed.load()) {
            const bytes = await owner.value.socket.readUntilClosed();
            if (owner.value.closed.load()) {
                return;
            }
            if (bytes === null) {
                if (!owner.value.ready.load() || !owner.value.idle()) {
                    throw new Error(prematureCloseMessage());
                }
                destroySession(owner);
                return;
            }
            nativeFeed(owner.value.engine, bytes);
            owner.value.deadline.touch();
            drain(owner);
            // SETTINGS, PING, WINDOW_UPDATE and other frames can unblock the writer.
            owner.value.output.wake();
        }
    } catch (error) {
        fail(owner, error);
    }
}

async function send(owner: owned<SessionPlatform>): Task<void> {
    try {
        while (!owner.value.closed.load()) {
            const bytes = nativeOutput(owner.value.engine);
            if (bytes.len() > 0) {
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
                if (!owner.value.closed.load()) {
                    await move(wait);
                }
            }
        }
    } catch (error) {
        fail(owner, error);
    }
}

export function start(owner: SessionPlatform): void {
    const registry = owner.value.registry.clone();
    if (registry !== null) {
        setSessionTimeout(owner, registry.value.delay.load());
        accepted(owner, registry);
    }
    if (owner.value.closed.load()) {
        return;
    }
    receive(owner.clone());
    if (!owner.value.closed.load()) {
        send(owner.clone());
    }
}

export async function handshake(owner: owned<SessionPlatform>): Task<void> {
    let ready = false;
    try {
        start(owner);
        while (!owner.value.closed.load() && !owner.value.ready.load()) {
            await owner.value.changed.next();
        }
        owner.value.check();
        if (owner.value.closed.load()) {
            throw new Error(prematureCloseMessage());
        }
        ready = true;
    } finally {
        if (!ready) {
            destroySession(owner);
        }
    }
}
