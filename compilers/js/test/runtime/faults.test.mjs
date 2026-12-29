import { contract } from "../support/run-text.mjs";
import test from "node:test";
import { installed, exercise } from "../support/project.mjs";

const shared = contract("failure/handlers/numeric-origins/original-error");

test("each fault retains its category, operation and UTF-16 site, including after unwinding", () => {
    const source = shared;
    const names = ["divide", "remainder", "rethrow", "add", "shift", "narrow", "at", "later"];
    const output = installed(source, names);
    exercise(
        output,
        `
        const source = ${JSON.stringify(source)};
        function fault(e, category, operation, text) {
            assert.ok(e instanceof Error && e.name === 'Error');
            assert.equal(e.message, { ZeroDivisor: "Division by zero", ShiftRange: "The shift count is out of range",
                ConversionRange: "The value does not fit the type", Bounds: "The index is out of range" }[category]);
            assert.equal(e.category, category);
            assert.equal(e.operation, operation);
            assert.equal(e.packageInstance, "project");
            assert.equal(e.source, "main.ts");
            assert.equal(e.start, source.indexOf(text));
            assert.equal(e.end, e.start + text.length);
            return true;
        }
        const division = e => fault(e, "ZeroDivisor", "Divide", "3 / n");
        assert.equal(api.divide(2), 1);
        assert.throws(() => api.divide(0), division);
        assert.throws(() => api.remainder(0), e => fault(e, "ZeroDivisor", "Remainder", "4 % n"));
        assert.throws(() => api.rethrow(0), division);
        // Checked addition is ordinary Tsonic code in common:checked.
        assert.equal(api.add(41), 42);
        assert.throws(() => api.add(2147483647), { message: "The result does not fit the type" });
        assert.throws(() => api.shift(32), e => fault(e, "ShiftRange", "ShiftLeft", "1 << n"));
        assert.throws(() => api.narrow(Infinity), e => fault(e, "ConversionRange", "Convert", "int32(n)"));
        assert.throws(() => api.at(2), e => fault(e, "Bounds", "Index", "a[n]"));
        await assert.rejects(api.later(0), error => { division(error); return true; });
    `,
    );
});
