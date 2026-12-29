import { Map } from "common:collections";
class File { constructor() {} @finish close(this: owned<File>): void {} }
export function run(all: mut<Map<string, File>>): void { all.set("a", new File()); }