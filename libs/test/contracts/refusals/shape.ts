import { spawn } from "common:threads";

interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 4; } }

function inspect(shape: owned<Shape>): int32 { return shape.area(); }

export function main(): void {
    const square: Shape = new Square();
    const worker = spawn<int32>(() => inspect(move(square)));
    if (move(worker).join() !== 4) throw new Error("area");
}
