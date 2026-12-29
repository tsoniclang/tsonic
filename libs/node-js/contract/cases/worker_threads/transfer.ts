import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { MessageChannel, MessagePort } from "node:worker_threads";
import { EventEmitter, EventSubscription, once } from "node:events";
import { stdout } from "node:process";

async function transfer(
    control: owned<MessageChannel>, carrier: owned<MessageChannel>,
    signal: owned<Rc<EventEmitter<string>>>, handoff: owned<EventSubscription>
): Task<void> {
    const readyTask = once(signal.value, "step");
    if (carrier.port1.isClosed()) throw new Error("carrier sender closed before transfer");
    control.port1.postMessage("handoff", carrier.port1);
    if (!carrier.port1.isClosed()) throw new Error("transferred sender still open");
    try {
        carrier.port1.postMessage("late");
        throw new Error("closed sender post succeeded");
    } catch (error) {
        if (!error.message.startsWith("ERR_CLOSED_MESSAGE_PORT")) throw move(error);
        stdout().write("sender closed\n");
    }
    const ready = await move(readyTask);
    if (ready !== "ready") throw new Error("handoff not received");
    handoff.close();
    if (!handoff.isClosed()) throw new Error("handoff listener still open");

    const doneTask = once(signal.value, "step");
    carrier.port2.postMessage("through");
    const done = await move(doneTask);
    if (done !== "done") throw new Error("transferred port unused");

    carrier.port2.close();
    carrier.port2.close();
    control.port1.close();
    control.port1.close();
    control.port2.close();
    control.port2.close();
    if (!carrier.port2.isClosed() || !control.port1.isClosed() || !control.port2.isClosed()) {
        throw new Error("port still open");
    }
    stdout().write("closed\n");
}

export async function main(): Task<void> {
    const control = new MessageChannel();
    const carrier = new MessageChannel();
    control.port1.start();
    control.port2.start();
    carrier.port1.start();
    carrier.port2.start();
    if (carrier.port1.isClosed() || carrier.port2.isClosed()) throw new Error("new carrier closed");

    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const readyLink = signal.downgrade();
    const state = signal.clone();
    const handoff = control.port2.onMessage(move((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<string>(message) || message !== "handoff") throw new Error("wrong handoff message");
        if (ports.len() !== 1) throw new Error("wrong transferred port count");
        let incoming = move(ports);
        const received = incoming.remove(0);
        const holder = new Rc<MessagePort>(move(received));
        holder.value.start();
        if (holder.value.isClosed()) throw new Error("received port closed");
        const captured = holder.clone();
        const doneLink = state.downgrade();
        holder.value.onMessage(move((innerMessage: owned<string | uint8[]>, innerPorts: owned<MessagePort[]>): void => {
            if (innerPorts.len() !== 0) throw new Error("unexpected inner ports");
            if (!is<string>(innerMessage) || innerMessage !== "through") throw new Error("wrong inner message");
            stdout().write("port " + innerMessage + "\n");
            captured.value.close();
            captured.value.close();
            if (!captured.value.isClosed()) throw new Error("received port still open");
            try {
                captured.value.postMessage("late");
                throw new Error("closed received post succeeded");
            } catch (error) {
                if (!error.message.startsWith("ERR_CLOSED_MESSAGE_PORT")) throw move(error);
                stdout().write("received closed\n");
            }
            const live = doneLink.upgrade();
            if (live === null) throw new Error("done signal lost");
            live.value.emit("step", "done");
        }));
        const live = readyLink.upgrade();
        if (live === null) throw new Error("ready signal lost");
        live.value.emit("step", "ready");
    }));

    await transfer(move(control), move(carrier), move(signal), move(handoff));
}
