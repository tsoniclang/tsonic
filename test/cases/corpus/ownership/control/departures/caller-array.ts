function pause(): void {}
export function closure(n: mut<int32>): void {
    let add = (): void => { n += 1; };
    pause();
    add();
}
type Box = { n: int32 };
export function run(): int32 { let values: int32[] = [3]; closure(values[0]); return values[0]; }