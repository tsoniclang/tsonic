function f(): void { let m = new Mutex<int32>(1); using a = m.lock(); m = new Mutex<int32>(2); }
export function main(): void {}