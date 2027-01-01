import { worker } from "common:executor/driver";
import { literal } from "common:network/address";
import {
    type Port,
    bindSocket,
    closeSocket,
    connectTo,
    listenOn,
    openSocket,
    socketName,
    waitPort,
} from "common:network/socket";
import { delay } from "common:network/turns";
import { channel, receiveAsync, spawn, type Sender } from "common:threads";

function listener(): Port {
    const address = literal("127.0.0.1", 0);
    if (address === null) {
        throw new Error("address");
    }
    const socket = openSocket(address.family, false);
    bindSocket(socket, address);
    listenOn(socket, 1);
    return socket;
}

async function failure(wait: owned<Task<void>>): Task<string> {
    try {
        await move(wait);
    } catch (error) {
        return error.message;
    }
    return "ready";
}

async function closing(socket: Port): Task<void> {
    await delay(1);
    closeSocket(socket);
}

// Two waits on one endpoint end together. A wait on another endpoint stays.
async function pendingWaits(): Task<void> {
    const socket = listener();
    const other = listener();
    const kept = failure(waitPort(other, false));
    const first = failure(waitPort(socket, false));
    const second = failure(waitPort(socket, false));
    await closing(socket);
    if ((await move(first)) !== "Endpoint closed" || (await move(second)) !== "Endpoint closed") {
        throw new Error("pending wait");
    }
    // The new listener can receive the number of the closed one.
    const reused = listener();
    const next = failure(waitPort(reused, false));
    await delay(1);
    closeSocket(reused);
    if ((await move(next)) !== "Endpoint closed") {
        throw new Error("reused number");
    }
    closeSocket(other);
    if ((await move(kept)) !== "Endpoint closed") {
        throw new Error("other endpoint");
    }
}

// The connection makes the listener ready before its owner polls again.
async function readyAndClosed(): Task<void> {
    const socket = listener();
    const wait = failure(waitPort(socket, false));
    const address = socketName(socket, false);
    const client = openSocket(address.family, false);
    const connecting = failure(connectTo(client, address));
    closeSocket(socket);
    if ((await move(wait)) !== "Endpoint closed") {
        throw new Error("ready and closed");
    }
    await move(connecting);
    closeSocket(client);
}

async function closedBefore(): Task<void> {
    const socket = listener();
    const wait = waitPort(socket, false);
    closeSocket(socket);
    if ((await failure(move(wait))) === "ready") {
        throw new Error("closed before the wait");
    }
}

async function waiting(socket: Port, sender: owned<Sender<boolean>>): Task<void> {
    sender.send(true);
    const message = await failure(waitPort(socket, false));
    sender.send(message !== "ready");
}

async function anotherThread(): Task<void> {
    const socket = listener();
    const { sender, receiver } = channel<boolean>(2);
    const thread = spawn((): void => {
        worker((): void => {
            waiting(socket, move(sender));
        });
    });
    const started = await receiveAsync<boolean>(receiver);
    if (started === null) {
        throw new Error("no waiting thread");
    }
    await delay(20);
    closeSocket(socket);
    const ended = await receiveAsync<boolean>(receiver);
    move(thread).join();
    if (ended === null || !ended.value) {
        throw new Error("wait on another thread");
    }
}

function withoutWaits(): void {
    const socket = listener();
    closeSocket(socket);
    let refused = false;
    try {
        closeSocket(socket);
    } catch {
        refused = true;
    }
    if (!refused) {
        throw new Error("second close");
    }
}

export async function main(): Task<void> {
    withoutWaits();
    await pendingWaits();
    await readyAndClosed();
    await closedBefore();
    await anotherThread();
}
