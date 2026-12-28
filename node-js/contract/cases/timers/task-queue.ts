// Jobs of which only some run at a time: a list of tasks, `await move(…)`, and an error that belongs to one of them.
import { stdout } from "node:process";
import { setTimeout } from "node:timers/promises";

class Job {
    readonly name: string;
    readonly delay: uint32;
    constructor(name: string, delay: uint32) { this.name = name; this.delay = delay; }

    async run(this: owned<Job>): Task<string> {
        await setTimeout(this.delay);
        if (this.name === "bad") throw new Error("the job bad failed");
        return `${this.name} after ${this.delay}`;
    }
}

class Runner {
    private waiting: Job[];
    private readonly limit: uint32;
    constructor(limit: uint32) { this.waiting = []; this.limit = limit; }

    add(this: mut<Runner>, job: owned<Job>): void { this.waiting.push(move(job)); }

    // Runs all jobs, at most `limit` at a time, and gives the results in the order of the jobs.
    async finish(this: owned<Runner>): Task<string[]> {
        let results: string[] = [];
        let running: Task<string>[] = [];
        while (this.waiting.len() > 0 || running.len() > 0) {
            while (running.len() < this.limit && this.waiting.len() > 0) {
                running.push(this.waiting.remove(0).run());
            }
            const first = running.remove(0);
            try {
                const result = await move(first);
                results.push(result);
            } catch (error) {
                results.push(error.message);
            }
        }
        return move(results);
    }
}

export async function main(): Task<void> {
    let runner = new Runner(2);
    runner.add(new Job("one", 20));
    runner.add(new Job("two", 5));
    runner.add(new Job("bad", 1));
    runner.add(new Job("four", 3));
    for (const line of await move(runner).finish()) stdout().write(`${line}\n`);
}
