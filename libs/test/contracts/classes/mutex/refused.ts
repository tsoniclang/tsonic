import { Mutex } from "common:mutex";

// Refuse the indicated use. SUSPEND03. The live guard cannot cross a suspension.
async function tick(): Task<void> {}
export async function main(): Task<void> {
    const mutex = new Mutex<uint32>(0);
    let guard = mutex.lock();
    await tick();
    guard.value = 1;
}
