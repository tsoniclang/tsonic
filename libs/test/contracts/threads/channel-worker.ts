import { channel, receiveAsync, spawn, type Receiver, type Sender } from "common:threads";
function produce(sender: owned<Sender<uint32>>): void {
    sender.send(11);
    sender.send(12);
    // The last sender ends here. Drain before observing end of input.
}

function consume(receiver: owned<Receiver<uint32>>): uint32 {
    const job = receiver.receive();
    if (job === null) {
        throw new Error("unexpected end");
    }
    return job.value;
}

export async function main(): Task<void> {
    const { sender, receiver } = channel<uint32>(1);
    const worker = spawn(() => produce(move(sender)));
    const first = await receiveAsync<uint32>(receiver);
    const second = await receiveAsync<uint32>(receiver);
    if (first === null || first.value !== 11) {
        throw new Error("first job");
    }
    if (second === null || second.value !== 12) {
        throw new Error("second job");
    }
    if ((await receiveAsync<uint32>(receiver)) !== null) {
        throw new Error("sender did not close");
    }
    move(worker).join();

    const { sender: input, receiver: output } = channel<uint32>(8);
    const reader = spawn<uint32>(() => consume(move(output)));
    input.send(42);
    if (move(reader).join() !== 42) {
        throw new Error("blocking receive");
    }
}
