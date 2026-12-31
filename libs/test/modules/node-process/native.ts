import { memoryUsage } from "node:process";

export function checkMemoryUsage(): void {
    if (memoryUsage.rss() <= 0) {
        throw new Error("memoryUsage.rss()");
    }
}
