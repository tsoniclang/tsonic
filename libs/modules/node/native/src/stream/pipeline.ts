import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { ReadableSource, WritableSink, StreamStage, StreamCompletion } from "./contracts";
import { chooseError } from "./state";

// A pipeline owns its source and destination. Composition exposes them as a duplex.
export interface Transfers {
    links(): uint32;
    read(link: uint32): Task<uint8[] | null>;
    write(link: uint32, data: owned<uint8[]>): Task<void>;
    end(link: uint32): Task<void>;
    fail(message: string): void;
}

// Link i reads the preceding stage (or the source) and writes stage i (or the destination).
// The chain stays intact until all active transfers and their cleanup have finished.
class Chain implements Transfers {
    private readonly source: origins<ReadableSource, source>;
    private readonly stages: origins<StreamStage[], stages>;
    private readonly destination: origins<WritableSink, destination>;
    private readonly closed: Atomic<boolean>;

    constructor(source: owned<ReadableSource>, stages: owned<StreamStage[]>, destination: owned<WritableSink>) {
        this.source = move(source);
        this.stages = move(stages);
        this.destination = move(destination);
        this.closed = new Atomic<boolean>(false);
    }

    fail(message: string): void {
        this.close();
    }

    links(): uint32 {
        return this.stages.len() + 1;
    }

    read(link: uint32): Task<uint8[] | null> {
        if (link === 0) {
            return this.source.read();
        }
        return this.stages[link - 1].read();
    }

    write(link: uint32, data: owned<uint8[]>): Task<void> {
        if (link === this.stages.len()) {
            return this.destination.write(move(data));
        }
        return this.stages[link].write(move(data));
    }

    end(link: uint32): Task<void> {
        if (link === this.stages.len()) {
            return this.destination.end();
        }
        return this.stages[link].end();
    }

    close(): void {
        if (this.closed.load()) {
            return;
        }
        this.closed.store(true);
        let failure: string | null = null;
        try {
            this.destination.close();
        } catch (error) {
            failure = error.message;
        }
        let next = this.stages.len();
        while (next > 0) {
            next -= 1;
            try {
                this.stages[next].close();
            } catch (error) {
                failure = error.message;
            }
        }
        this.source.close();
        if (failure !== null) {
            throw new Error(move(failure));
        }
    }
}

async function forward<T extends Transfers>(chain: owned<Rc<T>>, link: uint32): Task<void> {
    try {
        while (true) {
            const chunk = await chain.value.read(link);
            if (chunk === null) {
                await chain.value.end(link);
                return;
            }
            await chain.value.write(link, move(chunk));
        }
    } catch (error) {
        // Closing releases adjacent transfers even when this task is not the one being awaited.
        chain.value.fail(error.message);
        throw move(error);
    }
}

export async function transfer<T extends Transfers>(chain: owned<Rc<T>>): Task<void> {
    let tasks: Task<void>[] = [];
    try {
        let link = chain.value.links();
        while (link > 0) {
            link -= 1;
            tasks.push(forward(chain.clone(), link));
        }
        let failure: string | null = null;
        while (tasks.len() > 0) {
            const task = tasks.remove(tasks.len() - 1);
            try {
                await move(task);
            } catch (error) {
                failure = chooseError(failure, error.message);
            }
        }
        if (failure !== null) {
            throw new Error(move(failure));
        }
    } finally {
        tasks.clear();
    }
}

async function runPipeline(chain: owned<Rc<Chain>>): Task<void> {
    try {
        await transfer(chain.clone());
    } finally {
        chain.value.close();
    }
}

export function pipeline(source: owned<ReadableSource>, destination: owned<WritableSink>): Task<void> {
    const stages: StreamStage[] = [];
    return pipeline(move(source), move(stages), move(destination));
}

export function pipeline(
    source: owned<ReadableSource>,
    stage: owned<StreamStage>,
    destination: owned<WritableSink>,
): Task<void> {
    const stages: StreamStage[] = [move(stage)];
    return pipeline(move(source), move(stages), move(destination));
}

export function pipeline(
    source: owned<ReadableSource>,
    stages: owned<StreamStage[]>,
    destination: owned<WritableSink>,
): Task<void> {
    return runPipeline(new Rc<Chain>(new Chain(move(source), move(stages), move(destination))));
}

export async function finished(stream: owned<StreamCompletion>): Task<void> {
    await stream.finished();
}
