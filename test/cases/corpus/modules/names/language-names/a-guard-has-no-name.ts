export function run(m: Mutex<int32>): void { using g = m.lock(); see(g); }
function see(g: Guard<int32>): void {}