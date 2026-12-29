import assert from "node:assert/strict";
import { test } from "node:test";
import { random, run } from "../../../support/source.mjs";

// The model uses plain containers and saved addresses. No JS calling convention enters it.
const read = ([base, key]) => base[key];
const write = ([base, key], value) => {
    base[key] = structuredClone(value);
};
const step = (address, key) => [read(address), key];
const update = (address, n) => write(address, (read(address) + n) | 0);

const start = () => ({
    number: 1,
    pixel: { red: 2, blue: 3 },
    line: { from: { red: 4, blue: 5 }, to: { red: 6, blue: 7 } },
    row: [8, 9],
    grid: [
        { red: 10, blue: 11 },
        { red: 12, blue: 13 },
    ],
});
const definitions = `
    type Pixel = {red:int32,blue:int32};
    type Line = {from:Pixel,to:Pixel};
    type Row = int32[2];
    type Grid = Pixel[2];
    type Whole = {number:int32,pixel:Pixel,line:Line,row:Row,grid:Grid};
    class Cursor {
        at:mut<Pixel>; count:int32;
        constructor(p:mut<Pixel>, n:int32){this.at=p;this.count=n;}
    }
    interface Seen { change(this:mut<this>, by:int32):void; }
    class PixelRef implements Seen {
        at:mut<Pixel>;
        constructor(p:mut<Pixel>){this.at=p;}
        change(this:mut<PixelRef>, by:int32):void { actPixel(this.at,by); }
    }
    class LineRef implements Seen {
        at:mut<Line>;
        constructor(p:mut<Line>){this.at=p;}
        change(this:mut<LineRef>, by:int32):void { actLine(this.at,by); }
    }`;

// A generated path describes its source spelling and how the interpreter follows it.
function path(text, address) {
    return { text, address };
}
const root = name => path(name, state => [state, name]);
const field = (base, key) => path(base.text + "." + key, state => step(base.address(state), key));
const item = (base, key) => path(base.text + "[" + key + "]", state => step(base.address(state), state[key]));
const shapes = { number: "int32", pixel: "Pixel", line: "Line", row: "Row", grid: "Grid" };

class Loans {
    constructor(seed, counts) {
        const bits = random(seed);
        this.pick = n => bits.next().value % n;
        this.any = rows => rows[this.pick(rows.length)];
        this.count = name => {
            counts[name] = (counts[name] ?? 0) + 1;
        };
        this.helpers = [];
        this.ops = [];
        this.functions = [];
        this.index = () => this.any(["i", "j"]);
        this.color = () => this.any(["red", "blue"]);
        this.end = () => this.any(["from", "to"]);
    }

    add(source, act) {
        this.ops.push({ source: "{" + source + "}", act });
    }

    pixel() {
        return this.any([root("pixel"), field(root("line"), this.end()), item(root("grid"), this.index())]);
    }

    number() {
        return this.any([root("number"), field(this.pixel(), this.color()), item(root("row"), this.index())]);
    }

    // Several callees can be composed. Calls with two loans always start at different roots.
    helper(name, first, second) {
        const color = this.color(),
            end = this.end(),
            at = this.pick(2),
            offset = this.pick(30);
        const input = type =>
            ({
                number: "",
                pixel: "." + color,
                line: "." + end + "." + color,
                row: "[" + at + "]",
                grid: "[" + at + "]." + color,
            })[type];
        const select = (address, type) => {
            if (type === "number") {
                return address;
            }
            if (type === "row") {
                return step(address, at);
            }
            if (type === "pixel") {
                return step(address, color);
            }
            return step(step(address, type === "line" ? end : at), color);
        };
        const previous = this.helpers.filter(h => h.first === first && !h.second);
        const prior = previous.length && this.pick(2) ? this.any(previous) : null;
        const args = "a:mut<" + shapes[first] + ">," + (second ? "b:mut<" + shapes[second] + ">," : "") + "n:int32";
        this.functions.push(`function ${name}(${args}):void {
            ${prior ? prior.name + "(a,n);" : ""}
            a${input(first)} += n + ${offset};
            ${second ? "b" + input(second) + " = a" + input(first) + " + n;" : ""}
        }`);
        this.helpers.push({
            first,
            second,
            name,
            act(a, b, n) {
                if (prior) {
                    prior.act(a, null, n);
                }
                const found = select(a, first);
                update(found, n + offset);
                if (second) {
                    write(select(b, second), (read(found) + n) | 0);
                }
            },
        });
    }

    finders() {
        const end = this.end(),
            color = this.color();
        this.functions.push(`
            function findRow(r:mut<Row>, i:uint32):mut<int32,r> { return r[i]; }
            function choose(g:mut<Grid>, i:uint32):mut<Pixel,g> { return g[i]; }
            function findLine(l:mut<Line>):mut<int32,l> { return l.${end}.${color}; }
            function findGrid(g:mut<Grid>, i:uint32):mut<int32,g> { return choose(g,i).${color}; }`);
        const key = this.index();
        this.find = () =>
            this.any([
                path("findRow(row," + key + ")", item(root("row"), key).address),
                path("findLine(line)", field(field(root("line"), end), color).address),
                path("findGrid(grid," + key + ")", field(item(root("grid"), key), color).address),
            ]);
    }

    call(indirect) {
        const { name, first, second, act } = this.any(this.helpers),
            amount = 1 + this.pick(1000);
        const args = first + (second ? "," + second : "") + "," + amount;
        this.add((indirect ? "const invoke=" + name + ";invoke" : name) + "(" + args + ");", state =>
            act([state, first], [state, second], amount),
        );
        this.count(indirect ? "value" : "direct");
    }

    show() {
        const line = this.pick(2),
            type = line ? "Line" : "Pixel",
            target = line ? root("line") : this.pixel();
        const act = this.helpers.find(h => h.name === "act" + type).act,
            n = this.pick(1000);
        this.add(`let view:Seen = new ${type}Ref(${target.text}); view.change(${n});`, state =>
            act(target.address(state), null, n),
        );
        this.count("member");
    }

    change() {
        const to = this.number(),
            from = this.pick(2) ? this.number() : this.find(),
            next = this.pick(1000);
        this.add(`${to.text}=${next}; let v:mut<int32>=${from.text}; v += ${next};`, state => {
            write(to.address(state), next);
            update(from.address(state), next);
        });
        this.count("number");
        this.count("update");
    }

    replace() {
        const to = this.pixel(),
            from = this.pixel(),
            color = this.color(),
            n = this.pick(1000);
        this.add(`${to.text}=${from.text}.clone(); ${from.text}.${color}=${n};`, state => {
            write(to.address(state), read(from.address(state)));
            write(step(from.address(state), color), n);
        });
        this.count("object");
    }

    keep(inField) {
        const place = inField ? this.pixel() : this.find(),
            color = this.color(),
            n = this.pick(100);
        const bind = inField
            ? "let c=new Cursor(" + place.text + "," + n + ");"
            : "let held:mut<int32>=" + place.text + ";";
        const name = inField ? "c.at." + color : "held";
        this.add(`${bind} ${name}+=${n}; i=1-i; j=1-j; ${name}+=${n + 1};`, state => {
            const saved = inField ? step(place.address(state), color) : place.address(state);
            update(saved, n);
            state.i = 1 - state.i;
            state.j = 1 - state.j;
            update(saved, n + 1);
        });
        this.count(inField ? "field" : "kept");
    }

    capture(kind) {
        const to = this.pixel(),
            color = this.color(),
            n = this.pick(100),
            times = 1 + this.pick(3);
        const own = kind === "copied",
            begin = kind === "taken" ? "move(" : "",
            end = begin ? ")" : "";
        const held = own
            ? "let held=" + to.text + ".clone();"
            : kind === "taken"
              ? "let held=new Cursor(" + to.text + ",0);"
              : "let held:mut<Pixel>=" + to.text + ";";
        const access =
            kind === "taken"
                ? "let cursor:mut<Cursor> = held; let q:mut<Pixel> = cursor.at;"
                : "let q:mut<Pixel> = held;";
        const delta = 1 + this.pick(30);
        const mutate = `let inner=():void=>{ q.${color}+=${delta}; }; inner();`;
        this.add(
            `${held}
            let action=${begin}(n:int32):int32=>{ ${access} ${mutate} q.${color}+=n; return q.${color}; }${end};
            i=1-i; j=1-j;
            ${Array.from({ length: times }, (_, k) => "number+=action(" + (n + k) + ");").join("")}`,
            state => {
                const saved = read(to.address(state)),
                    value = own ? structuredClone(saved) : saved;
                state.i = 1 - state.i;
                state.j = 1 - state.j;
                for (let k = 0; k < times; ++k) {
                    update([value, color], delta);
                    update([value, color], n + k);
                    state.number = (state.number + value[color]) | 0;
                }
            },
        );
        this.count(kind);
        this.count("closure");
        this.count("inner");
    }

    returned() {
        const place = this.pixel(),
            color = this.color(),
            n = this.pick(1000);
        this.add(
            `const part=(p:mut<Pixel>):mut<int32,p> => p.${color};
            let v:mut<int32> = part(${place.text}); i=1-i; j=1-j; v+=${n};`,
            state => {
                const held = step(place.address(state), color);
                state.i = 1 - state.i;
                state.j = 1 - state.j;
                update(held, n);
            },
        );
        this.count("found");
    }

    write() {
        const names = Object.keys(shapes);
        for (let i = 0; i < 8; ++i) {
            const first = this.any(names);
            const second = this.pick(2) ? this.any(names.filter(name => name !== first)) : null;
            this.helper("f" + i, first, second);
        }
        this.helper("actPixel", "pixel", null);
        this.helper("actLine", "line", null);
        this.finders();
        const choices = [
            () => this.change(),
            () => this.replace(),
            () => this.call(true),
            () => this.call(false),
            () => this.keep(true),
            () => this.keep(false),
            () => this.show(),
            () => this.returned(),
            ...["lent", "copied", "taken"].map(kind => () => this.capture(kind)),
        ];
        for (let i = 0; i < 16; ++i) {
            this.any(choices)();
        }
        const parameters = names.map(name => name + ":owned<" + shapes[name] + ">").join(",");
        const result = names.map(name => name + ":move(" + name + ")").join(",");
        return (
            definitions +
            this.functions.join("\n") +
            `
            export function main(${parameters}):Whole {
                let i:uint32=0; let j:uint32=1;
                ${this.ops.map(op => op.source).join("\n")}
                return {${result}};
            }`
        );
    }

    expected() {
        const state = { ...start(), i: 0, j: 1 };
        for (const op of this.ops) {
            op.act(state);
        }
        const { i, j, ...values } = state;
        return values;
    }
}

test("random functions on loans do what an interpreter with addresses does", async () => {
    const counts = {},
        texts = [];
    for (let seed = 1; seed <= 200; seed += 1) {
        const loans = new Loans(seed, counts),
            source = loans.write();
        const { api, text } = await run(source).catch(error => {
            throw Error("seed " + seed + ": " + error.message, { cause: error });
        });
        const result = api.main(...Object.values(start()));
        assert.deepEqual(result, loans.expected(), "seed " + seed);
        texts.push(text);
    }
    for (const name of [
        "number",
        "object",
        "update",
        "direct",
        "value",
        "member",
        "kept",
        "field",
        "closure",
        "inner",
        "found",
        "lent",
        "taken",
        "copied",
    ]) {
        assert.ok(counts[name] > 50, name + " " + counts[name]);
    }
    const whole = texts.join("");
    for (const form of [/key_out\[0\] = /, / = keys\[0\]/, /\bat_key;/, /\.at_key = /]) {
        assert.ok(form.test(whole), String(form));
    }
    assert.doesNotMatch(whole, /this\.key = key;/);
});
