class Log { constructor() {} }
class Mark { log: mut<Log>; constructor(log: mut<Log>) { this; } }
type Few = Mark | never;
function make(log: mut<Log>): Few {}