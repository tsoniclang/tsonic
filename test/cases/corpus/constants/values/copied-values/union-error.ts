function make(): (Error | int32)[1] { return [new Error("a")]; }
export function run(): void { const value = comptime(make()[0]); }