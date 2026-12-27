interface Sink { put(s: owned<string>, n: int32): void; }
function write(sink: Sink | null, s: owned<string>): void { if (sink !== null) sink.put(move(s), 4); }
export function run(t: string): int32 { write(null, t + "!"); return 9; }