function size<N extends comptime<uint32>>(): uint32 { return N; }
function label(s: string): string { return s; }
export function run(): string {
    const text = `ok${2}`; const n = text === "ok2" ? 2 : 5;
    const row = size<n>();
    return label(text);
}