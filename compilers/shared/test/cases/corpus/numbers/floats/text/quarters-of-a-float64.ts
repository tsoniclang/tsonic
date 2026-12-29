function show(x: float64): string { return `${x}`; }
const low: string = show(1000000000000000.25);
const high: string = show(1000000000000000.75);
export function run(): boolean { return low === "1000000000000000.2" && high === "1000000000000000.8" && low === show(1000000000000000.25) && high === show(1000000000000000.75); }