import { scope } from "common:threads";
import { Sendable } from "lang:capabilities";

interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 4; } }

function inspect(shape: Shape & Sendable): void {
    if (shape.area() !== 4) throw new Error("area");
}

export function main(): void {
    const square: Shape & Sendable = new Square();
    scope(group => {
        group.spawn(() => inspect(square));
        group.spawn(() => inspect(square));
    });
}
