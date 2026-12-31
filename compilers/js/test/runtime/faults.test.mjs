import { contract } from "../support/run-text.mjs";
import test from "node:test";
import { installed, exercise } from "../support/project.mjs";

const shared = contract("failure/handlers/numeric-origins/original-error");

test("each fault retains its category and operation without source details, including after unwinding", () => {
    const source = shared;
    const names = ["divide", "remainder", "rethrow", "add", "shift", "narrow", "at", "later"];
    const output = installed(source, names);
    exercise(
        output,
        `
        function fault(e, category, operation) {
            assert.ok(e instanceof Error && e.name === 'Error');
            assert.equal(e.message, { ZeroDivisor: "Division by zero", ShiftRange: "The shift count is out of range",
                ConversionRange: "The value does not fit the type", Bounds: "The index is out of range" }[category]);
            assert.equal(e.category, category);
            assert.equal(e.operation, operation);
            for (const key of ["place", "packageInstance", "source", "start", "end"]) {
                assert.equal(key in e, false, key);
            }
            return true;
        }
        const division = e => fault(e, "ZeroDivisor", "Divide");
        assert.equal(api.divide(2), 1);
        assert.throws(() => api.divide(0), division);
        assert.throws(() => api.remainder(0), e => fault(e, "ZeroDivisor", "Remainder"));
        assert.throws(() => api.rethrow(0), division);
        // Checked addition is ordinary Tsonic code in common:checked.
        assert.equal(api.add(41), 42);
        assert.throws(() => api.add(2147483647), { message: "The result does not fit the type" });
        assert.throws(() => api.shift(32), e => fault(e, "ShiftRange", "ShiftLeft"));
        assert.throws(() => api.narrow(Infinity), e => fault(e, "ConversionRange", "Convert"));
        assert.throws(() => api.at(2), e => fault(e, "Bounds", "Index"));
        await assert.rejects(api.later(0), error => { division(error); return true; });
    `,
    );
});
