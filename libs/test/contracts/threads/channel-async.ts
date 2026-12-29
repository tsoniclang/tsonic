import { channel, receiveAsync, sendAsync, type Received } from "common:threads";

function cancel<T>(task: owned<Task<T>>): void {}

// Queue the wake before cancelling the first waiter. No other operation
// will wake the survivor. Closing the channel must not be needed.
async function readerRace(): Task<void> {
    const jobs = channel<uint32>(1);
    const first = receiveAsync<uint32>(jobs.receiver);
    const second = receiveAsync<uint32>(jobs.receiver);
    const sent = sendAsync<uint32>(jobs.sender, 73);
    cancel<Received<uint32> | null>(move(first));
    await move(sent);
    const job = await move(second);
    if (job === null || job.value !== 73) {
        throw new Error("surviving reader lost its wake");
    }
}

async function writerRace(): Task<void> {
    const jobs = channel<uint32>(1);
    await sendAsync<uint32>(jobs.sender, 1);
    const first = sendAsync<uint32>(jobs.sender, 2);
    const second = sendAsync<uint32>(jobs.sender, 3);
    const taken = receiveAsync<uint32>(jobs.receiver);
    cancel<void>(move(first));
    const original = await move(taken);
    if (original === null || original.value !== 1) {
        throw new Error("accepted a write into a full channel");
    }
    await move(second);
    const job = await receiveAsync<uint32>(jobs.receiver);
    if (job === null || job.value !== 3) {
        throw new Error("surviving writer lost its wake");
    }
}

export async function main(): Task<void> {
    await readerRace();
    await writerRace();
}
