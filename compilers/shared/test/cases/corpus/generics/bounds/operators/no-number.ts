function need<T extends Add>(x: T): void {}
export function run(): void { need<boolean>(true); }
