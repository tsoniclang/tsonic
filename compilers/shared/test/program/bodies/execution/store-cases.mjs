import { fileClass } from "../damage.mjs";

// Both readers trace the exported entry. A call label names a source call
// below, not the operations inside it. Initial local declarations are silent.
// "spread xs" observes the named source before the next child. "install dst"
// commits the replacement, including an installation on a failed old end.
// "check 2" is the required third pattern element. The two earlier tests
// mean "element present". An elision neither binds nor checks an element.
// "end old" and "end fresh" close the first and second suspended sequences.
// A failed action has a separate "fail ..." event at that same site.
export const storeCases = [
    {
        name: "direct list prefix before a suffix call",
        content: {
            library: true,
            ambient: { app: ["lang:all"] },
            source: `function f(): int32 { return 4; }
                export function grow(): uint32 {
                    let xs: int32[] = [1];
                    xs = [...xs, f()];
                    return xs.len();
                }`,
        },
        entry: "grow",
        scenarios: [
            {
                inputs: [],
                decisions: [],
                faults: [],
                schedule: [],
                events: ["spread xs", "call f", "install xs"],
                result: { returned: 2 },
            },
        ],
    },
    {
        name: "a conditional prefix belongs to the selected arm alone",
        content: {
            library: true,
            ambient: { app: ["lang:all"] },
            source: `function f(): int32 { return 4; }
                function g(): int32 { return 5; }
                export function choose(same: boolean): uint32 {
                    let xs: int32[] = [1];
                    const ys: int32[] = [2, 3];
                    xs = same ? [...xs, f()] : [...ys, g()];
                    return xs.len();
                }`,
        },
        entry: "choose",
        scenarios: [
            {
                inputs: [true],
                decisions: [true],
                faults: [],
                schedule: [],
                events: ["spread xs", "call f", "install xs"],
                result: { returned: 2 },
            },
            {
                inputs: [false],
                decisions: [false],
                faults: [],
                schedule: [],
                events: ["spread ys", "call g", "install xs"],
                result: { returned: 3 },
            },
        ],
    },
    {
        name: "nested choice visits the inner test only on the outer miss",
        content: {
            library: true,
            ambient: { app: ["lang:all"] },
            source: `function f(): int32 { return 4; }
                function g(): int32 { return 5; }
                function h(): int32 { return 6; }
                export function nested(outer: boolean, inner: boolean): uint32 {
                    let xs: int32[] = [1];
                    const ys: int32[] = [2, 3];
                    xs = outer ? [...ys, f()] : inner ? [...xs, g(), ...ys] : [...ys, h(), 7, 8];
                    return xs.len();
                }`,
        },
        entry: "nested",
        scenarios: [
            {
                inputs: [true, true],
                decisions: [true],
                faults: [],
                schedule: [],
                events: ["spread ys", "call f", "install xs"],
                result: { returned: 3 },
            },
            {
                inputs: [false, true],
                decisions: [false, true],
                faults: [],
                schedule: [],
                events: ["spread xs", "call g", "spread ys", "install xs"],
                result: { returned: 4 },
            },
            {
                inputs: [false, false],
                decisions: [false, false],
                faults: [],
                schedule: [],
                events: ["spread ys", "call h", "install xs"],
                result: { returned: 5 },
            },
        ],
    },
    {
        name: "default call before a required element after a hole",
        content: {
            library: true,
            ambient: { app: ["lang:all"] },
            source: `function mark(): int32 { return 8; }
                export function unpack(full: boolean): int32 {
                    const xs: int32[] = full ? [1, 2, 3] : [];
                    const [a = mark(), , c] = move(xs);
                    return a + c;
                }`,
        },
        entry: "unpack",
        scenarios: [
            {
                inputs: [false],
                decisions: [false, false],
                faults: ["check 2"],
                schedule: [],
                events: ["call mark", "check 2", "fail check 2"],
                result: { raised: "The index is out of range" },
            },
            {
                inputs: [true],
                decisions: [true, true],
                faults: [],
                schedule: [],
                events: ["check 2"],
                result: { returned: 4 },
            },
        ],
    },
    {
        name: "replacement installs once even if closing the old sequence fails",
        content: {
            library: true,
            ambient: { app: ["lang:all"] },
            boundary: true,
            source: `import { started } from "./boundary";
                function* pending(fail: owned<boolean>): Sequence<int32> {
                    try { yield 1; } finally { if (fail) throw new Error("old"); }
                }
                function open(fail: boolean): Sequence<int32> { return started(pending(fail)); }
                export function replace(fail: boolean): int32 {
                    let dst = open(fail);
                    dst = open(false);
                    return 9;
                }`,
        },
        entry: "replace",
        scenarios: [
            {
                inputs: [false],
                decisions: [],
                faults: [],
                schedule: [],
                events: ["call open", "call open", "end old", "install dst", "end fresh"],
                result: { returned: 9 },
            },
            {
                inputs: [true],
                decisions: [],
                faults: ["end old"],
                schedule: [],
                events: ["call open", "call open", "end old", "fail end old", "install dst", "end fresh"],
                result: { raised: "old" },
            },
        ],
    },
    {
        // On the two failures the real broker cannot have, distinguish each
        // acquired value by the number stored by its constructor. Files 1 and
        // 3 are the originals, 4 is the guard and 5 and 6 are replacements.
        name: "a failed acquisition ends exactly the live prefix",
        content: {
            library: true,
            ambient: { app: ["lang:all"] },
            boundary: true,
            source:
                fileClass +
                `
                function acquire(n: int32): File {
                    if (n === 0) throw new Error("factory");
                    return new File(n);
                }
                export function retire(initial: int32, next: int32): int32 {
                    let pending = acquire(1);
                    let notifications = acquire(initial);
                    {
                        const guard = acquire(4);
                        pending = acquire(5);
                        notifications = acquire(next);
                        return 9;
                    }
                }`,
        },
        entry: "retire",
        scenarios: [
            {
                inputs: [0, 6],
                decisions: [],
                faults: ["call acquire"],
                schedule: [],
                events: ["call acquire", "call acquire", "fail call acquire", "end 1"],
                result: { raised: "factory" },
            },
            {
                inputs: [3, 0],
                decisions: [],
                faults: ["call acquire"],
                schedule: [],
                events: [
                    "call acquire",
                    "call acquire",
                    "call acquire",
                    "call acquire",
                    "end 1",
                    "install pending",
                    "call acquire",
                    "fail call acquire",
                    "end 4",
                    "end 3",
                    "end 5",
                ],
                result: { raised: "factory" },
            },
            {
                inputs: [3, 6],
                decisions: [],
                faults: [],
                schedule: [],
                events: [
                    "call acquire",
                    "call acquire",
                    "call acquire",
                    "call acquire",
                    "end 1",
                    "install pending",
                    "call acquire",
                    "end 3",
                    "install notifications",
                    "end 4",
                    "end 6",
                    "end 5",
                ],
                result: { returned: 9 },
            },
        ],
    },
];
