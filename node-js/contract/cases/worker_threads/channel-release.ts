import { drop } from "lang:classes";
import { BroadcastChannel } from "node:worker_threads";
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
    const channel = new BroadcastChannel("removal");
    const messageOwner = new Trace("message");
    const messageLink = channel.onMessage(move((data: owned<string | uint8[]>): void => { messageOwner.touch(); }));
    const errorOwner = new Trace("error");
    const errorLink = channel.onMessageError(move((why: Error): void => { errorOwner.touch(); }));
    stdout().write("ready\n");
    messageLink.close();
    messageLink.close();
    errorLink.close();
    errorLink.close();
    channel.close();
    const last = new Trace("late");
    const removed = channel.onMessageError(move((why: Error): void => { last.touch(); }));
    stdout().write("done\n");
    removed.close();
}
