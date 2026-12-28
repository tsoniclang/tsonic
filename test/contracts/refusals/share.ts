import { scope } from "common:threads";
import { Send } from "lang:capabilities";

interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 4; } }

function inspect(shape: Shape & Send): void {
    if (shape.area() !== 4) throw new Error("area");
}

export function main(): void {
    const square: Shape & Send = new Square();
    scope(group => {
        group.spawn(() => inspect(square));
        group.spawn(() => inspect(square));
    });
}
