import assert from "node:assert/strict";
import test from "node:test";
import { checkClient, emit } from "./source.mjs";

test("a thread promise permits only its implementation module to contain unsafe code", () => {
    const { project, diagnostic } = emit(`
        import { Unsafe } from "lang:unsafe";
        import { Send } from "lang:capabilities";
        class Ticket implements Unsafe<Send> {
            readonly id: int32;
            constructor(id: int32) { this.id = id; }
        }
        function consume<T extends Send>(item: T): void {}
        export function transfer(): int32 {
            const ticket = new Ticket(7);
            consume<Ticket>(ticket);
            return ticket.id;
        }`);
    assert.equal(diagnostic, null);
    const find = name => project.files.find(file => file.path === name || file.path.endsWith("/" + name)).text;
    assert.match(find("tsonic_threads.rs"), /^#!\[warn\(dead_code\)\]\n/);
    assert.match(find("tsonic_threads.rs"), /unsafe impl/);
    assert.match(find("tsonic_types.rs"), /#!\[forbid\(unsafe_code\)\]/);
    assert.match(find("app/main.rs"), /#!\[forbid\(unsafe_code\)\]/);
    checkClient(project, "assert_eq!(library::transfer(), 7);");
});
