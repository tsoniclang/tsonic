import { Unknown } from "common:interop";

export function main(): void {
    const value = Unknown.from(true).asNumber<string>();
}
