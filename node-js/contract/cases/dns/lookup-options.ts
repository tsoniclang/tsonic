import { startsWith } from "common:text";
import { lookup, LookupOptions, Resolver, ResolverOptions } from "node:dns";
import { lookupAll } from "node:dns";
import { stdout } from "node:process";

export async function main(): Task<void> {
    for (const order of ["verbatim", "ipv4first", "ipv6first"]) {
        let opts = new LookupOptions();
        opts.hints = 0;
        opts.order = order;
        opts.verbatim = false;
        opts.family = 0;
        const result = await lookup("127.0.0.1", opts);
        if (result.address !== "127.0.0.1" || result.family !== 4) throw new Error(order);
        const results = await lookupAll("127.0.0.1", opts);
        if (results.len() !== 1 || results[0].address !== result.address || results[0].family !== 4) {
            throw new Error(order + " lookupAll");
        }
    }
    const resolver = new Resolver(new ResolverOptions(-1, 4));
    resolver.setServers(["127.0.0.1:5353"]);
    for (const entry of ["127.0.0.1 127.0.0.2", "127.0.0.1,127.0.0.2"]) {
        try {
            resolver.setServers(["127.0.0.2", entry]);
            throw new Error("multiple servers in one entry");
        } catch (error) {
            if (!error.message.startsWith("ERR_INVALID_IP_ADDRESS:")) throw move(error);
        }
        const current = resolver.getServers();
        if (current.len() !== 1 || current[0] !== "127.0.0.1:5353") throw new Error("changed servers on failure");
    }
    resolver.cancel();
    stdout().write("resolver-options ok\n");
}
