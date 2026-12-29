function call<T>(body: () => T): T { return body(); }
function fail(): void { throw new Error("called"); }
export function run(): void { call<void>(fail); }