class Log { text: string; constructor() { this.text = ""; } }
function name(log: mut<Log>): string { log.text = `${log.text}n`; return log.text.clone(); }
export function run(): string { let log = new Log(); switch (name(log)) { case "n": log.text = `${log.text}1`; default: log.text = `${log.text}0`; } return log.text; }