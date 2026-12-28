import { rejects, rejectsCode, doesNotReject } from "node:assert";
import { stdout } from "node:process";

async function fail(): Task<void> { throw new Error("expected"); }
async function coded(): Task<void> { throw new Error("E_EXPECTED: detail"); }
async function pass(): Task<void> {}

export async function main(): Task<void> {
    await rejects(fail);
    await doesNotReject(pass);
    await doesNotReject(pass, "must resolve");
    await rejectsCode(coded, "E_EXPECTED");
    await rejectsCode(coded, "E_EXPECTED", "expected a coded rejection");
    let failures = 0;
    try { await doesNotReject(fail, "unwanted"); }
    catch (error) {
        if (error.message !== "ERR_ASSERTION: unwanted") throw move(error);
        failures += 1;
    }
    try { await rejectsCode(pass, "E_EXPECTED"); }
    catch (error) {
        if (error.message !== "ERR_ASSERTION: Missing expected rejection.") throw move(error);
        failures += 1;
    }
    if (failures !== 2) throw new Error("wrong callback result accepted");
    let detected = false;
    try { await rejectsCode(coded, "E_OTHER", "different code"); }
    catch (error) {
        if (error.message !== "ERR_ASSERTION: different code") throw new Error(error.message);
        detected = true;
    }
    if (!detected) throw new Error("wrong code accepted");
    try { await rejects(pass, "missing rejection"); }
    catch (error) { stdout().write(error.message + "\n"); }
}
