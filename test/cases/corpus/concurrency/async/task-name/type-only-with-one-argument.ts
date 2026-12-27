export function construct(): void { new Promise<int32>(); }
export function member(): void { Promise.all(); }
export function none(v: Promise): void {}
export function two(v: Promise<int32, string>): void {}