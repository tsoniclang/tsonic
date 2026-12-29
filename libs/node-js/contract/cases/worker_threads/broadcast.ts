import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { BroadcastChannel } from "node:worker_threads";
import { EventEmitter, EventSubscription, once } from "node:events";
import { stdout } from "node:process";

function checkNames(sender: BroadcastChannel, peer: BroadcastChannel, other: BroadcastChannel): void {
    if (sender.name() !== "room" || peer.name() !== "room" || other.name() !== "other") {
        throw new Error("wrong channel name");
    }
    if (sender.isClosed() || peer.isClosed() || other.isClosed()) throw new Error("new channel is closed");
    stdout().write("names room/other\n");
}

async function deliver(
    sender: owned<BroadcastChannel>, signal: owned<Rc<EventEmitter<string>>>, removed: owned<EventSubscription>
): Task<BroadcastChannel> {
    const textTask = once(signal.value, "step");
    sender.postMessage("hello");
    const text = await move(textTask);
    if (text !== "text") throw new Error("text broadcast not received");

    removed.close();
    removed.close();
    if (!removed.isClosed()) throw new Error("broadcast listener still open");

    const bytesTask = once(signal.value, "step");
    let payload: uint8[] = [9, 8];
    sender.postMessage(move(payload));
    const bytes = await move(bytesTask);
    if (bytes !== "bytes") throw new Error("bytes broadcast not received");
    return move(sender);
}

function closeChannels(sender: BroadcastChannel, peer: BroadcastChannel, other: BroadcastChannel): void {
    sender.close();
    sender.close();
    peer.close();
    peer.close();
    other.close();
    other.close();
    if (!sender.isClosed() || !peer.isClosed() || !other.isClosed()) throw new Error("channel still open");
    stdout().write("closed\n");
    try {
        sender.postMessage("late");
        throw new Error("closed broadcast post succeeded");
    } catch (error) {
        if (!error.message.startsWith("ERR_CLOSED_MESSAGE_PORT")) throw move(error);
        stdout().write("post closed\n");
    }
}

export async function main(): Task<void> {
    const sender = new BroadcastChannel("room");
    const peer = new BroadcastChannel("room");
    const other = new BroadcastChannel("other");
    checkNames(sender, peer, other);

    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const activeLink = signal.downgrade();
    const active = peer.onMessage(move((message: owned<string | uint8[]>): void => {
        let token = "";
        if (is<string>(message)) {
            if (message !== "hello") throw new Error("wrong broadcast text");
            stdout().write("text " + message + "\n");
            token = "text";
        } else if (is<uint8[]>(message)) {
            if (message.len() !== 2 || message[0] !== 9 || message[1] !== 8) {
                throw new Error("wrong broadcast bytes");
            }
            stdout().write("bytes 9,8\n");
            token = "bytes";
        } else {
            throw new Error("wrong broadcast type");
        }
        const live = activeLink.upgrade();
        if (live === null) throw new Error("signal lost");
        live.value.emit("step", token);
    }));
    const removed = peer.onMessage((message: owned<string | uint8[]>): void => {
        if (!is<string>(message) || message !== "hello") throw new Error("removed broadcast listener ran");
        stdout().write("extra first\n");
    });
    const senderListener = sender.onMessage((message: owned<string | uint8[]>): void => {
        throw new Error("sender received own broadcast");
    });
    const otherListener = other.onMessage((message: owned<string | uint8[]>): void => {
        throw new Error("other channel received broadcast");
    });

    const delivered = await deliver(move(sender), move(signal), move(removed));

    active.close();
    active.close();
    senderListener.close();
    otherListener.close();
    if (!active.isClosed() || !senderListener.isClosed() || !otherListener.isClosed()) {
        throw new Error("broadcast listener still open");
    }
    closeChannels(delivered, peer, other);
}
