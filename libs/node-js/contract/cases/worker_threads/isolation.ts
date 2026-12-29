import { Rc } from "common:rc";
import { MessageChannel, MessagePort } from "node:worker_threads";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const channel = new MessageChannel();
    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const link = signal.downgrade();
    const mutate = channel.port2.onMessage((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        let bytes = move(message);
        if (!is<uint8[]>(bytes)) throw new Error("bytes expected");
        bytes[0] = 8;
        stdout().write("mutated\n");
    });
    const check = channel.port2.onMessage(move((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<uint8[]>(message) || message[0] !== 7) throw new Error("listener shared bytes");
        const live = link.upgrade();
        if (live !== null) live.value.emit("done", "isolated");
    }));
    channel.port2.start();
    const waiting = once(signal.value, "done");
    let data: uint8[] = [7];
    channel.port1.postMessage(data);
    data[0] = 9;
    const result = await move(waiting);
    stdout().write(result + "\n");
    mutate.close();
    check.close();
    channel.port1.close();
    channel.port2.close();
}
