import { isIP, isIPv4, isIPv6 } from "node:net";

export function main(): void {
    if (isIP("127.0.0.1") !== 4 || !isIPv4("127.0.0.1")) throw new Error("v4");
    if (!isIPv6("::1") || isIP("invalid") !== 0) throw new Error("v6");
}
