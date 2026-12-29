import { Map } from "common:collections";
type Point = { x: int32, y: int32, label: string };
export function sum(points: Point[]): int32 { let all: int32 = 0; for (const { x, y } of points) all += x * y; return all; }
export function values(numbers: int32[]): int32 {
    let map = new Map<int32, int32>();
    for (const number of numbers) map.set(number, number + 1);
    let all: int32 = 0;
    for (const { value } of map) all += value;
    return all;
}
export function changed(point: Point): int32 { let { x, y } = point; x += y; y = x; return x + y; }
export function sumPoints(): int32 {
    let points: Point[] = [{ x: 2, y: 3, label: "a" }, { x: 4, y: 5, label: "b" }];
    return sum(points);
}
export function changedPoint(): int32 {
    const p: Point = { x: 1, y: 2, label: "" };
    return changed(p);
}