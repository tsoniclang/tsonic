import { Rc } from "common:rc";
import { drop } from "lang:classes";
import { Reader, pump } from "./engine";
import { observeTask, reportUncaught } from "./platform";

export class Input {
    readonly reader: Rc<Reader>;

    constructor(reader: owned<Reader>) {
        this.reader = new Rc<Reader>(move(reader));
    }

    pause(): void {
        this.reader.value.paused.store(true);
    }

    resume(): void {
        if (this.reader.value.ended.value.load()) {
            return;
        }
        const paused = this.reader.value.paused.load();
        this.reader.value.paused.store(false);
        if (this.reader.value.reading.load()) {
            if (paused) {
                this.reader.value.drained.wake();
            }
            return;
        }
        this.reader.value.reading.store(true);
        observeTask(
            pump(this.reader.clone()),
            move((error: Error): void => {
                reportUncaught(error.message);
            }),
        );
    }

    @drop
    release(this: mut<Input>): void {
        this.reader.value.ended.value.store(true);
        try {
            this.reader.value.drained.wake();
        } catch {}
    }
}
