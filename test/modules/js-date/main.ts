import { Date } from "js:date";

export function main(): void {
    const epoch = new Date(int64(0));
    if (epoch.getTime() !== 0 || epoch.getUTCFullYear() !== 1970) throw new Error("epoch");
    if ((Date.parse("1970-01-01T00:00:00Z") ?? -1) !== 0) throw new Error("parse");
}
