// The same declarations and facts for every target. Native code lives with the adapters.
const text = `export class Tx {
    id: int32;
    constructor(n: int32) { this.id = n; }
    @finish end(this: owned<Tx>): void { reset(this); record(this.id); }
}
export declare function reset(tx: mut<Tx>): void;
export declare function record(n: int32): void;
export declare function drain(): int32;
export declare function notes(): int32[];
export declare function failClose(): void;
export declare function abs(n: int32): int32;
export declare function abs(flag: boolean): boolean;
export declare function apply(f: () => int32): int32;
export declare function keep(f: owned<() => int32>): void;
export declare function callKept(): int32;
export declare class B implements ImplicitlyCopyable {
    constructor(n: int32);
    value(): int32;
}
export declare function started(items: owned<Sequence<int32>>): Sequence<int32>;
`;

const input = { escapes: "no" }, nonminimum = { ...input, requires: "minimum" };
const item = (name, facts) => ({ name, id: "boundary#" + name, facts });
const operation = (name, inputs, other = {}) => item(name, { fails: false, reenters: false, thread: "any", requires: "nothing", inputs, ...other });

export const boundary = {
    instance: "app", module: "boundary", logical: "boundary.ts", path: "src/boundary.ts", text,
    named: [
        operation("reset", [{ ...input, writes: ["contents", "none"] }]),
        operation("record", [input]),
        operation("drain", []),
        operation("notes", []),
        operation("failClose", [], { fails: true }),
        operation("abs(int32)", [nonminimum]),
        operation("abs(boolean)", [input]),
        operation("apply", [{ ...input, calls: ["during"], accepts: "passes" }], { fails: true, reenters: true }),
        operation("keep", [{ ...input, keeps: true, calls: ["later"], accepts: "native" }]),
        operation("callKept", [], { fails: true, reenters: true }),
        item("B", { category: "handle", identity: true }),
        operation("B.constructor", [nonminimum]),
        operation("B.value", [], { receiver: input }),
        operation("started", [input], { thread: "program" }),
    ],
};
