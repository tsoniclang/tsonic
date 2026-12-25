// Stands in for express in the sample of docs/handbook/packages.md. `listen` makes two requests and compares the answers.
import assert from "node:assert/strict";

export default function express() {
    const routes = [], answers = [];
    process.on("exit", code => { if (code === 0) assert.deepEqual(answers, ["User a", "User b"]); });
    return {
        get: (path, answer) => { routes.push({ path, answer }); },
        listen: port => {
            assert.equal(port, 3000);
            assert.deepEqual(routes.map(route => route.path), ["/users/:id"]);
            setImmediate(() => {
                for (const id of ["a", "b"]) routes[0].answer({ params: { id } }, { send: text => { answers.push(text); } });
            });
        },
    };
}
