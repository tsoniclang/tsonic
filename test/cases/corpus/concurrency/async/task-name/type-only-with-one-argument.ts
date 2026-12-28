export function construct(): void { new WorkJob<int32>(); }
export function member(): void { WorkJob.all(); }
export function none(v: WorkJob): void {}
export function two(v: WorkJob<int32, string>): void {}