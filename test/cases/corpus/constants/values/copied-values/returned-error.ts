function make(): Error[1] { return [new Error("seven")]; }
export function run(): void { const value = comptime(make()[0]); }