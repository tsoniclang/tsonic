import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { MessageChannel, MessagePort } from "node:worker_threads";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";

async function binaryMessages(channel: owned<MessageChannel>, signal: owned<Rc<EventEmitter<string>>>): Task<MessageChannel> {
    const bytesTask = once(signal.value, "step");
    let payload: uint8[] = [0, 127, 255];
    channel.port1.postMessage(move(payload));
    const bytes = await move(bytesTask);
    if (bytes !== "bytes") throw new Error("bytes delivery");

    const emptyTask = once(signal.value, "step");
    let empty: uint8[] = [];
    channel.port1.postMessage(move(empty));
    const zero = await move(emptyTask);
    if (zero !== "empty") throw new Error("empty bytes delivery");
    return move(channel);
}

function closeChannel(channel: MessageChannel): void {
    channel.port1.close();
    channel.port1.close();
    channel.port2.close();
    channel.port2.close();
    if (!channel.port1.isClosed() || !channel.port2.isClosed()) throw new Error("port still open");
    stdout().write("closed\n");
    try {
        channel.port1.postMessage("late");
        throw new Error("closed post succeeded");
    } catch (error) {
        if (!error.message.startsWith("ERR_CLOSED_MESSAGE_PORT")) throw move(error);
        stdout().write("post closed\n");
    }
    try {
        channel.port2.postMessage("late");
        throw new Error("closed post succeeded");
    } catch (error) {
        if (!error.message.startsWith("ERR_CLOSED_MESSAGE_PORT")) throw move(error);
        stdout().write("post closed 2\n");
    }
}

export async function main(): Task<void> {
    const channel = new MessageChannel();
    if (channel.port1.isClosed() || channel.port2.isClosed()) throw new Error("new channel is closed");
    channel.port1.start();
    channel.port2.start();

    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const link = signal.downgrade();
    const active = channel.port2.onMessage(move((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (ports.len() !== 0) throw new Error("unexpected ports");
        let token = "";
        if (is<string>(message)) {
            if (message !== "alpha") throw new Error("wrong text");
            stdout().write("text " + message + "\n");
            token = "text";
        } else if (is<uint8[]>(message)) {
            if (message.len() === 3 && message[0] === 0 && message[1] === 127 && message[2] === 255) {
                stdout().write("bytes 0,127,255\n");
                token = "bytes";
            } else if (message.len() === 0) {
                stdout().write("bytes empty\n");
                token = "empty";
            } else {
                throw new Error("wrong bytes");
            }
        } else {
            throw new Error("wrong message type");
        }
        const live = link.upgrade();
        if (live === null) throw new Error("signal lost");
        live.value.emit("step", token);
    }));
    const removable = channel.port2.onMessage((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (ports.len() !== 0) throw new Error("unexpected ports");
        if (!is<string>(message) || message !== "alpha") throw new Error("removed listener ran");
        stdout().write("listener first\n");
    });

    const textTask = once(signal.value, "step");
    channel.port1.postMessage("alpha");
    const text = await move(textTask);
    if (text !== "text") throw new Error("text delivery");

    removable.close();
    removable.close();
    if (!removable.isClosed()) throw new Error("listener still open");

    const delivered = await binaryMessages(move(channel), move(signal));

    active.close();
    active.close();
    if (!active.isClosed()) throw new Error("active listener still open");
    closeChannel(delivered);
}
