class Work { task: Task<int32>; constructor(task: owned<Task<int32>>) { this.task = move(task); } }
function send<T extends Send>(value: T): void {}
export function run(value: Work): void { send(value); }