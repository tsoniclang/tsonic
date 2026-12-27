function read(): string {
    try { throw new Error("detail"); } catch (e) { return e.message; }
}
export function run(): string { return read() + "!"; }