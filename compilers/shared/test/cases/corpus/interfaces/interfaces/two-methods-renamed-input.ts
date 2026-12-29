interface Task<T> { run(value: T): void; finish(): void; }
class Work implements Task<int32> { run(other: int32): void {} finish(): void {} }
export function run(): void { const job: Task<int32> = new Work(); job.run(3); job.finish(); }