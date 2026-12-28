import { getDefaultResultOrder, lookup } from "node:dns";

export async function main(): Task<void> {
    if (getDefaultResultOrder().isEmpty) throw new Error("order");
    const addr = await lookup("127.0.0.1");
    if (addr.address !== "127.0.0.1") throw new Error("address");
}
