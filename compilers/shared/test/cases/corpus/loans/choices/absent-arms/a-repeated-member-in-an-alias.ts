class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log>; n: int32; constructor(log: mut<Log>) { this.log = log; this.n = 1; } }
type Few = Mark | Mark;
function make(log: mut<Log>): Few { return new Mark(log); }
export function run(): int32 { let log = new Log(); const m = make(log); return m.log.n; }