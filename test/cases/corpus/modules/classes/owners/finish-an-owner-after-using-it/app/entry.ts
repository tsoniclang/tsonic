import { Conn, drain } from "lib";
export function run(): int32 {
    const c = new Conn();
    c.go();
    c.go();
    move(c).close();
    return drain();
}