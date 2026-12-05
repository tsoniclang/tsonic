import { nativeInt32Input } from "./native-int32-input.mjs";

export async function nativeCoalescingInput(fixture, source, entries) {
  const input = await nativeInt32Input(fixture, source, true, entries);
  const nativeFacts = { ...input.snapshot.nativeFacts, integerOverflow: [
    { carrier: "int32", operation: "add", result: "int32", law: "wrap" },
    { carrier: "int32", operation: "negate", result: "int32", law: "wrap" },
    ...input.snapshot.nativeFacts.integerOverflow.filter(row => row.carrier !== "int32"),
  ] };
  return { ...input, snapshot: { ...input.snapshot, nativeFacts } };
}

export const wt4Input = fixture => nativeCoalescingInput(fixture, `
    let seed: Native = 7;
    function next(): Native { seed = seed + 1; return seed; }
    export function f(x: Native | null = next(), y: Native = x ?? 0): Native { return (x ?? -1) + y; }
    export function calls(): Native { return f() + f(null) + f(undefined) + f(1) + f(1, 2); }
  `, ["f", "calls"]);
