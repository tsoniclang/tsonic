import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { channel, receiveAsync, sendAsync, type Received } from "common:threads";
import { drop } from "lang:classes";

function cancel<T>(task: owned<Task<T>>): void {}

class Job {
    private readonly drops: Arc<Atomic<uint32>>;

    constructor(drops: owned<Arc<Atomic<uint32>>>) {
        this.drops = move(drops);
    }

    @drop
    release(this: mut<Job>): void {
        this.drops.value.store(this.drops.value.load() + 1);
    }
}

function capacity(): void {
    try {
        channel<uint32>(0);
    } catch {
        return;
    }
    throw new Error("accepted zero capacity");
}

async function nullable(): Task<void> {
    const jobs = channel<uint32 | null>(1);
    await sendAsync<uint32 | null>(jobs.sender, null);
    const next = sendAsync<uint32 | null>(jobs.sender, 9);
    const first = await receiveAsync<uint32 | null>(jobs.receiver);
    if (first === null || first.value !== null) {
        throw new Error("null job lost");
    }
    await move(next);
    jobs.sender.close();
    jobs.sender.close();
    const last = await receiveAsync<uint32 | null>(jobs.receiver);
    if (last === null || last.value !== 9) {
        throw new Error("queue did not drain in order");
    }
    if ((await receiveAsync<uint32 | null>(jobs.receiver)) !== null) {
        throw new Error("no end");
    }
}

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

async function abandon(): Task<void> {
    const drops = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const jobs = channel<Job>(1);
    await sendAsync<Job>(jobs.sender, new Job(drops.clone()));
    const blocked = sendAsync<Job>(jobs.sender, new Job(drops.clone()));
    if (drops.value.load() !== 0) {
        throw new Error("early release");
    }
    jobs.receiver.close();
    jobs.receiver.close();
    if (drops.value.load() !== 1) {
        throw new Error("queued job must end once");
    }
    try {
        await move(blocked);
    } catch (error) {
        if (error.message !== "Channel closed") {
            throw move(error);
        }
        if (drops.value.load() !== 2) {
            throw new Error("unaccepted job must end once");
        }
        return;
    }
    throw new Error("send succeeded after receiver close");
}

export async function main(): Task<void> {
    capacity();
    await nullable();
    await readerRace();
    await writerRace();
    await abandon();
}
