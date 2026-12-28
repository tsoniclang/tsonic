import { structuredClone, console } from "js:globals";

type Point = { x: int32, y: int32 };

export function main(): void {
    const source: Point = { x: 1, y: 2 };
    let result = structuredClone(source);
    result.x = 9;
    if (source.x !== 1 || result.x !== 9 || structuredClone("text") !== "text") throw new Error("copy");
    console.log("independent copy");
}
