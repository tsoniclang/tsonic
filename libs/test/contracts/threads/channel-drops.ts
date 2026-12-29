import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { channel, receiveAsync, sendAsync, type Received } from "common:threads";
import { drop } from "lang:classes";

class Job {
    readonly id: uint32;
    private readonly drops: Arc<Atomic<uint32>>;

    constructor(id: uint32, drops: owned<Arc<Atomic<uint32>>>) {
        this.id = id;
        this.drops = move(drops);
    }

    @drop
    release(this: mut<Job>): void {
        this.drops.value.fetchAdd(1);
    }
}

function cancel<T>(task: owned<Task<T>>): void {}

async function queued(): Task<void> {
    const kept = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const refused = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const jobs = channel<Job>(1);
    const accepted = sendAsync<Job>(jobs.sender, new Job(11, kept.clone()));
    cancel<void>(move(accepted));
    const waiting = sendAsync<Job>(jobs.sender, new Job(12, refused.clone()));
    if (kept.value.load() !== 0 || refused.value.load() !== 0) {
        throw new Error("early drop");
    }
    cancel<void>(move(waiting));
    if (refused.value.load() !== 1 || kept.value.load() !== 0) {
        throw new Error("cancelled wrong job");
    }
    jobs.sender.close();
    {
        const only = await receiveAsync<Job>(jobs.receiver);
        if (only === null || only.value.id !== 11) {
            throw new Error("admitted job lost");
        }
        if (kept.value.load() !== 0) {
            throw new Error("release before delivery ended");
        }
    }
    if ((await receiveAsync<Job>(jobs.receiver)) !== null) {
        throw new Error("cancelled job delivered");
    }
    jobs.receiver.close();
    if (kept.value.load() !== 1 || refused.value.load() !== 1) {
        throw new Error("wrong delivery count");
    }
}

async function cancelledRead(): Task<void> {
    const finished = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const jobs = channel<Job>(1);
    cancel<Received<Job> | null>(receiveAsync<Job>(jobs.receiver));
    await sendAsync<Job>(jobs.sender, new Job(21, finished.clone()));
    if (finished.value.load() !== 0) {
        throw new Error("cancelled reader took the job");
    }
    const delivered = receiveAsync<Job>(jobs.receiver);
    cancel<Received<Job> | null>(move(delivered));
    if (finished.value.load() !== 1) {
        throw new Error("discarded result still live");
    }
    jobs.receiver.close();
    jobs.sender.close();
    if (finished.value.load() !== 1) {
        throw new Error("duplicate release after close");
    }
}

async function refusedSend(): Task<void> {
    const pending = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const refused = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const jobs = channel<Job>(1);
    await sendAsync<Job>(jobs.sender, new Job(31, pending.clone()));
    jobs.receiver.close();
    if (pending.value.load() !== 1) {
        throw new Error("buffered job retained");
    }
    try {
        await sendAsync<Job>(jobs.sender, new Job(32, refused.clone()));
    } catch (error) {
        if (error.message !== "Channel closed") {
            throw move(error);
        }
        if (pending.value.load() !== 1 || refused.value.load() !== 1) {
            throw new Error("refused job owner");
        }
        return;
    }
    throw new Error("closed receiver admitted a job");
}

export async function main(): Task<void> {
    await queued();
    await cancelledRead();
    await refusedSend();
}
