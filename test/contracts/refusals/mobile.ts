import { spawn } from "common:threads";
import { Sendable } from "lang:capabilities";

interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 4; } }

function inspect(shape: owned<Shape & Sendable>): int32 { return shape.area(); }

export function main(): void {
    const square: Shape & Sendable = new Square();
    const worker = spawn<int32>(() => inspect(move(square)));
    if (move(worker).join() !== 4) throw new Error("area");
}
