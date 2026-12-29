import { indexedWait } from "./readings.mjs";

export const loopSource = `
    function more(): boolean { return false; }
    function keep(): boolean { return true; }
    function tick(): void {}
    export function loop(): void {
        while (more() && keep()) tick();
    }
`;

export const sequenceSource = `
    function finish(): void {}
    export function* values(): Sequence<int32> {
        try { yield 4; yield 7; }
        finally { finish(); }
    }
`;

export const flows = { loop: loopSource, values: sequenceSource, run: indexedWait };

// Script only calls crossing the fixture boundary. The walkers must decide
// whether to make each call, when to pause, and what to retain until resume.
export const scenarios = [
    { entry: "loop", more: [false], keep: [], expected: ["more false", "return"] },
    { entry: "loop", more: [true], keep: [false], expected: ["more true", "keep false", "return"] },
    {
        entry: "loop",
        more: [true, true, false],
        keep: [true, true],
        expected: ["more true", "keep true", "tick", "more true", "keep true", "tick", "more false", "return"],
    },
    { entry: "values", requests: 0, expected: ["close", "closed"] },
    { entry: "values", requests: 1, expected: ["request", "offer 4", "close", "finish", "closed"] },
    {
        entry: "values",
        requests: 2,
        expected: ["request", "offer 4", "request", "offer 7", "close", "finish", "closed"],
    },
    { entry: "run", xs: [], ready: false, expected: ["next", "check 0", "raise The index is out of range"] },
    ...[true, false].map(ready => ({
        entry: "run",
        xs: [41],
        ready,
        expected: [
            "next",
            "check 0",
            "observe 41",
            "step",
            ready ? "ready" : "pending",
            "turn",
            "resume 1",
            "f 41 1",
            "return 42",
        ],
    })),
];
