function show(x: float32): string { return `${x}`; }
const low: string = show(2097152.25);
const high: string = show(2097152.75);
export function run(): boolean { return low === "2097152.2" && high === "2097152.8" && low === show(2097152.25) && high === show(2097152.75); }