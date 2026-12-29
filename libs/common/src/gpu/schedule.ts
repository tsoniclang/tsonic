import { Copy } from "lang:capabilities";
import {
    type NativeQueue,
    type Point,
    type Graph,
    recording,
    checkpoint,
    depend,
    capture,
    replayGraph,
    order,
    transferFaults,
    clearFaults,
    graphHome,
    pointInfo,
    properties,
} from "platform:gpu";
import { supports } from "./memory";
import { observe } from "./completion";

export class Mark implements Copy {
    readonly point: Point;

    constructor(point: Point) {
        this.point = point;
    }

    async reached(): Task<void> {
        await observe(this.point);
    }

    async until(next: Mark): Task<uint64> {
        const a = pointInfo(this.point);
        const b = pointInfo(next.point);
        if (!a.timed || !b.timed || a.device !== b.device) {
            throw new Error("GPU timing requires two marks on one supported device");
        }
        const first = observe(this.point);
        const last = observe(next.point);
        const start = await move(first);
        const end = await move(last);
        if (start === null || end === null) {
            throw new Error("GPU timestamp unavailable");
        }
        if (end < start) {
            throw new Error("The second GPU mark precedes the first");
        }
        return end - start;
    }
}

export class Steps implements Copy {
    readonly graph: Graph;

    constructor(graph: Graph) {
        this.graph = graph;
    }
}

export function mark(queue: NativeQueue): Mark {
    if (recording(queue)) {
        throw new Error("A GPU recording cannot contain a mark");
    }
    return new Mark(checkpoint(queue, supports(queue, "timing")));
}

export function after(queue: NativeQueue, point: Mark): void {
    if (recording(queue)) {
        throw new Error("A GPU recording cannot wait for a mark");
    }
    depend(queue, point.point);
}

export function record(queue: NativeQueue, commands: () => void): Steps {
    if (recording(queue)) {
        throw new Error("Nested GPU recording");
    }
    if (!supports(queue, "recording")) {
        throw new Error("GPU recording is unavailable");
    }
    return new Steps(capture(queue, commands));
}

export function replay(queue: NativeQueue, steps: Steps): void {
    const home = graphHome(steps.graph);
    if (properties(home).device !== properties(queue).device) {
        throw new Error("Cannot replay on a different GPU");
    }
    if (recording(home) || recording(queue)) {
        throw new Error("Cannot replay during GPU recording");
    }
    if (home === queue) {
        replayGraph(steps.graph);
        return;
    }
    checkpoint(home, false);
    checkpoint(queue, false);
    order(home, queue);
    replayGraph(steps.graph);
    order(queue, home);
    transferFaults(queue, home);
    order(home, queue);
    clearFaults(home);
}
