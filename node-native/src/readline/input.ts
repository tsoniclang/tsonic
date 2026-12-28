import { Mutex } from "lang:threads";
import { Reader, pump } from "./engine";

class Active {
    task: Task<void> | null;

    constructor() { this.task = null; }
}

export class Input {
    readonly reader: Shared<Reader>;
    private readonly active: Mutex<Active>;

    constructor(reader: owned<Reader>) {
        this.reader = new Shared<Reader>(move(reader));
        this.active = new Mutex<Active>(new Active());
    }

    pause(): void {
        this.reader.value.paused.store(true);
        let task: Task<void> | null = null;
        {
            using guard = this.active.lock();
            task = replace(guard.value.task, null);
        }
        task = null;
        this.reader.value.reading.store(false);
    }

    resume(): void {
        if (this.reader.value.ended.value.load() || this.reader.value.reading.load()) return;
        this.reader.value.paused.store(false);
        this.reader.value.reading.store(true);
        const task = pump(copy(this.reader));
        using guard = this.active.lock();
        guard.value.task = move(task);
    }
}
