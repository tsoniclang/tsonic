import { performance } from "js:performance";

export function main(): void {
    const start = performance.now();
    if (performance.now() < start || performance.timeOrigin() <= 0.0) throw new Error("clock");
    performance.mark("start");
    performance.clearMarks("start");
}
