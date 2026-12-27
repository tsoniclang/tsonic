function pause(): void {}
export function closure(n: mut<int32>): void {
    let add = (): void => { n += 1; };
    pause();
    add();
}