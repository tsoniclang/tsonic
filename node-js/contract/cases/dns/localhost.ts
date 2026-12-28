import { lookup, LookupOptions, Resolver } from "node:dns";
import { lookupAll } from "node:dns/promises";
import { stdout } from "node:process";
export async function main(): Task<void> {
    let options = new LookupOptions();
    options.family = 4;
    const result = await lookup("127.0.0.1", options);
    if (result.address !== "127.0.0.1" || result.family !== 4) throw new Error("family");
    const results = await lookupAll("::1");
    if (results.count !== 1 || results[0].family !== 6) throw new Error("address");
    const resolver = new Resolver();
    resolver.cancel();
    stdout().write("local addresses ok\n");
}
