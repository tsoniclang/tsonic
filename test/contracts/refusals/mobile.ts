import { spawn } from "common:threads";
import { Send } from "lang:capabilities";

interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 4; } }

function inspect(shape: owned<Shape & Send>): int32 { return shape.area(); }

export function main(): void {
    const square: Shape & Send = new Square();
    const worker = spawn<int32>(() => inspect(move(square)));
    if (move(worker).join() !== 4) throw new Error("area");
}
