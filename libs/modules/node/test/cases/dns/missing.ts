import { startsWith } from "common:text";
import { lookup } from "node:dns";
import { lookupAll } from "node:dns";
import { connect } from "node:net";
import { stderr, stdout } from "node:process";

function check(error: Error, name: string): void {
    if (error.message.startsWith("ENOTFOUND:")) return;
    if (error.message.startsWith("EAI_AGAIN:")) {
        stderr().write(name + " EAI_AGAIN: resolver unavailable\n");
        return;
    }
    throw new Error(name + " " + error.message);
}

export async function main(): Task<void> {
    const host = "missing.invalid.";
    try { await lookup(host); throw new Error("resolved"); }
    catch (error) { check(error, "dns"); }
    try { await lookupAll(host); throw new Error("resolved"); }
    catch (error) { check(error, "dns/promises"); }
    try {
        const unexpected = await connect(80, host);
        unexpected.close();
        throw new Error("connected");
    } catch (error) { check(error, "net"); }
    stdout().write("missing host rejected\n");
}
