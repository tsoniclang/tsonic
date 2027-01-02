import assert from "node:assert/strict";
import { checked } from "../readings.mjs";

// A key is a property of its subject, including when a plain call
// reaches it through an open application. A closed subject never varies.
export function identityDefinitions(api) {
    const source = `
        import { typeid } from "lang:ast";
        class Cell<T> {
            values: T[];
            constructor() { this.values = []; }
        }
        function reserve<T>(): uint32 { return typeid<T>(); }
        function outer<T>(): uint32 { return reserve<Cell<T>>(); }
        function route<T>(): uint32 { return outer<T>(); }
        function fixed<T>(): uint32 { return typeid<Cell<int32>>(); }
        function same<T>(): uint32 { return reserve<Cell<int32>>(); }
        export function run(): boolean {
            return route<int32>() !== route<boolean>() &&
                fixed<int32>() === fixed<boolean>() &&
                same<int32>() === same<boolean>();
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["reserve", "outer", "route", "fixed", "same"]) {
        const pair = rows.filter(body => body.definition.name === name);
        assert.equal(pair.length, 2, name);
        const [a, b] = pair.map(body => groups[body.number + 1]);
        assert.equal(a, b, name);
        const [left, right] = pair.map(body => api.factPaths(assembly, selected, body.number, 0));
        assert.deepEqual(left, name === "reserve" ? [0] : [], name);
        assert.deepEqual(left, right, name);
        if (name === "outer" || name === "route") {
            assert.deepEqual(api.factPaths(assembly, selected, pair[0].number, 3), [0], name);
            const callees = api.directApplications(assembly, selected, pair[0].number, null);
            assert.equal(new Set(callees).size, 2, name);
        }
    }
}
