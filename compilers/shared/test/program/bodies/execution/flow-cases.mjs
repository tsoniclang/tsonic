import { indexedWait } from "../readings.mjs";

export const loopSource = `
    function more(left: int32): boolean { return left !== 0; }
    function keep(active: boolean): boolean { return active; }
    function tick(): void {}
    export function loop(count: int32, active: boolean): void {
        let left = count;
        while (more(left) && keep(active)) {
            tick();
            left = left - 1;
        }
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

// Supply only initial inputs, request counts and task readiness.
export const scenarios = [
    { entry: "loop", inputs: [0, true], expected: ["more false", "return"] },
    { entry: "loop", inputs: [1, false], expected: ["more true", "keep false", "return"] },
    {
        entry: "loop",
        inputs: [2, true],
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
    // Ready delivery follows the chosen target. A pending wait always resumes later.
    ...[
        { ready: true, deferReady: false },
        { ready: true, deferReady: true },
        { ready: false, deferReady: false },
    ].map(({ ready, deferReady }) => ({
        entry: "run",
        xs: [41],
        ready,
        deferReady,
        expected: [
            "next",
            "check 0",
            "observe 41",
            "step",
            ready ? "ready" : "pending",
            ...(ready && !deferReady ? [] : ["turn"]),
            "resume 1",
            "f 41 1",
            "return 42",
        ],
    })),
];
