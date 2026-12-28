import { getenv } from "std.os.env";

export function variable(name: string): string | null {
    // The default stays in Mojo. A stored environment value cannot contain a zero.
    const value = getenv(name, "\x00");
    return value === "\x00" ? null : value;
}
