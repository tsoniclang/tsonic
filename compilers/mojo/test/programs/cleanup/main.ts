// A handler of a library fails while main waits, and then the cleanup of main fails too. The last error is reported.
import { fail, print, sleep } from "./later.js";

async function part(): Task<void> {
    try {
        await sleep(60000);
    } finally {
        print("part cleanup");
    }
}

export async function main(): Task<void> {
    fail(1);
    try {
        await part();
    } finally {
        print("main cleanup");
        throw new Error("the cleanup failed");
    }
}
