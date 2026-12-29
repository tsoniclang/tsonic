function change(items: mut<int32[]>): void {}
export function run(items: mut<int32[]>): void { for (const item of items) change(items); }