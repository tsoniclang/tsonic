import process from "node:process";
const input = process.argv[2];
process.stdout.write(input === "env" ? (process.env.TSONIC_CHILD_TEST ?? "empty") : "out:" + input);
process.stderr.write("err");
process.exitCode = input === "bad" ? 7 : 0;
