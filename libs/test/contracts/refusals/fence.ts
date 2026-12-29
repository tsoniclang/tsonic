import { fence, Relaxed } from "common:atomic";

export function main(): void {
    fence(Relaxed);
}
