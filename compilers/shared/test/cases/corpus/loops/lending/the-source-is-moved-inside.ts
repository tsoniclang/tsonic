function take(items: owned<int32[]>): void {}
export function run(): void { let items: int32[] = [1]; for (const item of items) { take(move(items)); items = []; } }