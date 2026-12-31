import { now } from "platform:clock";
import { currentOwner } from "../events/program";
import { notifyEnding } from "../process/status";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Wake as Writer, arm as open, posted as register, wait, shutdown } from "./broker";
import { Port, type Posted } from "./posts";
import { Loop, run } from "./loop";
import { enter } from "./entry";
import { once } from "lang:ownership";
import { finishProgram } from "platform:process";
import { Cell } from "../cell";
import { Rc } from "../rc";

export class Wake implements Clone {
    private readonly writer: Writer;

    private constructor(writer: owned<Writer>) {
        this.writer = move(writer);
    }

    static arm(): Wake {
        return new Wake(open());
    }

    static posted(): Posted {
        const { queue, writer, ticket, task } = register();
        return { port: new Port(new Wake(move(writer)), move(queue)), ticket, task: move(task) };
    }

    [operators.clone](this: Wake): Wake {
        return new Wake(this.writer.clone());
    }

    signal(): void {
        this.writer.signal();
    }
}

export function timeNow(): int64 {
    return now(false);
}

// A local change is already on the stack of the blocking driver.
export function changed(): void {}

export function poll(depth: uint32): void {
    wait(0, depth);
}

function drain(loop: Loop): void {
    let notified = false;
    while (true) {
        try {
            if (loop.ready()) {
                notified = false;
                continue;
            }
            if (!loop.failed()) {
                const delay = loop.timeout(false);
                if (loop.port.pending()) {
                    continue;
                }
                if (delay !== null) {
                    if (delay !== 0) {
                        wait(delay, 0);
                    }
                    continue;
                }
                if (!notified) {
                    notified = true;
                    try {
                        notifyEnding(currentOwner(), true, 0);
                    } catch (error) {
                        loop.report(move(error), false);
                    }
                    continue;
                }
            }
            if (loop.retireOne()) {
                continue;
            }
            if (loop.port.retire(loop.failed())) {
                return;
            }
        } catch (error) {
            loop.report(move(error), true);
        }
    }
}

export function start(body: owned<once<() => void>>): void {
    // The entry owns its captures. Keep the result outside the executor
    // slots that close retires. Failure in enter or close wins.
    const status = new Rc<Cell<int32>>(new Cell<int32>(0));
    const result = status.clone();
    enter(
        move((): void => {
            body();
            result.value.set(run());
        }),
    );
    const code = status.value.get();
    if (code !== 0) {
        finishProgram(code);
    }
}

export function drive(loop: Loop): int32 {
    drain(loop);
    loop.ended();
    try {
        shutdown();
    } catch (error) {
        loop.report(move(error), true);
    }
    const code = notifyEnding(currentOwner(), false, loop.failed() ? 1 : 0);
    loop.checkFailure();
    return code;
}
