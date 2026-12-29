import test from "node:test";
import { compile, exercise, inert } from "../support/project.mjs";

test("copyable fields are independent while transfer preserves a reference object's identity", () => {
    const source = `
        import { Copy } from "lang:capabilities";
        import { reference } from "lang:classes";
        class Point implements Copy {
            x: int32;
            constructor(x: int32) { this.x = x; }
        }
        @reference class Camera {}
        export function duplicate(): int32 {
            const original = new Point(1);
            let other = original;
            other.x = 2;
            return original.x * 10 + other.x;
        }
        export function transfer(camera: owned<Camera>): Camera { return move(camera); }
        export function scalar(n: owned<int32>): int32 { return move(n); }
    `;
    const output = compile({ "main.ts": source }, { names: ["duplicate", "transfer", "scalar"] });
    inert(output);
    exercise(
        output,
        `
        const camera = {};
        assert.equal(api.duplicate(), 12);
        assert.equal(api.transfer(camera), camera);
        assert.equal(api.scalar(17), 17);
    `,
    );
});

// The same spelling must still cite CALL04 at the use in command output.
for (const reverse of [false, true]) {
    test("the command reports a tie in either declaration order " + reverse, async () => {
        const selection = await examples("functions/selection/programs");
        const { source } = selection["order-" + Number(reverse)];
        compile(
            { "main.ts": source + "function tied(): string { return describe(int32(42)); }" },
            { names: ["explicit", "byDefault", "narrow", "numeric", "text"], reject: /main\.ts:\d+:\d+ CALL04/ },
        );
    });
}
import { examples } from "../support/run-text.mjs";
