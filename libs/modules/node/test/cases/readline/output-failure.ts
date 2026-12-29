import { Rc } from "common:rc";
import { createInterface, ReadLineOptions } from "node:readline";
import { WritableSink, PassThrough } from "node:stream";
import { stdout, onUncaughtException } from "node:process";
import { EventEmitter, once } from "node:events";

class Broken implements WritableSink {
    async write(bytes: owned<uint8[]>): Task<void> { throw new Error("prompt output failed"); }
    async end(): Task<void> {}
    close(): void {}
}

export async function main(): Task<void> {
    const bus = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const reported = once(bus.value, "reported");
    const notice = bus.clone();
    const listener = onUncaughtException(move((message: string, code: string): void => {
        stdout().write(message + "\n");
        notice.value.emit("reported", message);
    }));
    let options = new ReadLineOptions(new PassThrough());
    options.output = new Broken();
    const reader = createInterface(move(options));
    reader.prompt();
    reader.close();
    await move(reported);
}
