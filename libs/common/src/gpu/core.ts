import { Copy, Plain } from "lang:capabilities";
import { room } from "platform:gpu";
import { done } from "./completion";
import { Buffer, Room } from "./buffer";
import type { At } from "./device";
import { NativeQueue, Limits, allQueues, deviceLimits, firstQueue, newQueue, supports } from "./memory";
import { run } from "./native";
import { automatic, validate } from "./launch";
import { Mark, Steps, mark, after, record, replay } from "./schedule";
import type { Grid } from "./shape";
import { Staging, empty, upload, writeTo } from "./transfer";

export { Buffer, Room } from "./buffer";
export { At, Cells, Wave } from "./device";
export { Limits } from "./memory";
export { Mark, Steps } from "./schedule";
export { Staging } from "./transfer";
export { Grid, Triple, line, plane, space } from "./shape";

export type Queue = Gpu;

export class Gpu implements Copy {
    private readonly native: NativeQueue;
    readonly limits: Limits;

    private constructor(queue: NativeQueue) {
        this.native = queue;
        this.limits = deviceLimits(queue);
    }

    static async first(): Task<Gpu | null> {
        const queue = firstQueue();
        if (queue === null) {
            return null;
        }
        return new Gpu(queue);
    }

    static async all(): Task<Gpu[]> {
        let devices: Gpu[] = [];
        for (const queue of allQueues()) {
            devices.push(new Gpu(queue));
        }
        return move(devices);
    }

    queue(): Queue {
        return new Gpu(newQueue(this.native));
    }

    has(feature: string): boolean {
        return supports(this.native, feature);
    }

    done(): Task<void> {
        return done(this.native);
    }

    mark(): Mark {
        return mark(this.native);
    }

    after(point: Mark): void {
        after(this.native, point);
    }

    record(commands: (queue: Queue) => void): Steps {
        return record(this.native, () => commands(this));
    }

    replay(steps: Steps): void {
        replay(this.native, steps);
    }

    buffer<T extends Plain>(values: Slice<T>): Buffer<T> {
        return new Buffer<T>(upload<T>(this.native, values));
    }

    empty<T extends Plain>(count: uint32): Buffer<T> {
        return new Buffer<T>(empty<T>(this.native, count));
    }

    write<T extends Plain>(buffer: Buffer<T>, values: Slice<T>): void {
        writeTo<T>(this.native, buffer.native, values);
    }

    staging<T extends Plain>(count: uint32): Staging<T> {
        return new Staging<T>(this.native, count);
    }

    room<T extends Plain>(count: uint32): Room<T> {
        return new Room<T>(room<T>(count));
    }

    each(count: uint32, kernel: (at: At) => void): void {
        this.eachSpace(count, 1, 1, kernel);
    }

    eachPlane(width: uint32, height: uint32, kernel: (at: At) => void): void {
        this.eachSpace(width, height, 1, kernel);
    }

    eachSpace(width: uint32, height: uint32, depth: uint32, kernel: (at: At) => void): void {
        if (width === 0 || height === 0 || depth === 0) {
            return;
        }
        this.run(automatic(width, height, depth, this.limits), kernel);
    }

    run(grid: Grid, kernel: (at: At) => void): void {
        validate(grid, this.limits);
        run(this.native, grid, kernel);
    }
}
