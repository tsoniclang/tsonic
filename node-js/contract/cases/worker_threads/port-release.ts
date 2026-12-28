import { drop } from "lang:classes";
import { MessageChannel, MessagePort } from "node:worker_threads";
import { stdout } from "node:process";

class Trace {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }

    touch(): void {}

    @drop
    release(this: mut<Trace>): void {
        try { stdout().write(this.label + "\n"); } catch {}
    }
}

export function main(): void {
    const pair = new MessageChannel();
    const messageOwner = new Trace("message");
    const messageLink = pair.port1.onMessage(move((data: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => { messageOwner.touch(); }));
    const errorOwner = new Trace("error");
    const errorLink = pair.port1.onMessageError(move((why: Error): void => { errorOwner.touch(); }));
    const closeOwner = new Trace("close");
    const closeLink = pair.port1.onClose(move((): void => { closeOwner.touch(); }));
    stdout().write("ready\n");
    messageLink.close();
    messageLink.close();
    errorLink.close();
    errorLink.close();
    closeLink.close();
    closeLink.close();
    pair.port1.close();
    pair.port2.close();
    const last = new Trace("late");
    const removed = pair.port1.onMessageError(move((why: Error): void => { last.touch(); }));
    stdout().write("done\n");
    removed.close();
}
