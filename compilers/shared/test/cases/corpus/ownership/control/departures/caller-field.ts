function pause(): void {}
export function closure(n: mut<int32>): void {
    let add = (): void => { n += 1; };
    pause();
    add();
}
type Box = { n: int32 };
export function run(): int32 { let obj: Box = { n: 3 }; closure(obj.n); return obj.n; }