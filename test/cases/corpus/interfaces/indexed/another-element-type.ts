export function run(items: int32[]): void { const seen: borrow<Indexed<string>> = items; }
export function bound<S extends Indexed<string>>(items: S): void {}
export function pass(items: int32[]): void { bound(items); }