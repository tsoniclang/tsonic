import {test} from "node:test";
import assert from "node:assert/strict";
import {readdirSync,readFileSync,existsSync} from "node:fs";
import {dirname,join} from "node:path";

const allowed = {
    tree:[], printer:["tree"], layout:[], selection:["layout"],
    emit:["selection","layout","tree"], runtime:[], options:[], result:[],
    project:["emit","printer","tree","layout","selection","options","result"],
    index:["project","options","result"], libraries:[], command:["libraries","index","options","result"]
};
function layer(path) {
    const [root,name] = path.split("/");
    return root==="src" ? name.replace(/\.ts$/,"") : root;
}
test("only command combines reader and emitter",()=>{
    for (const root of ["src","command","libraries"]) {
        for (const name of readdirSync(root,{recursive:true})) {
            if (!name.endsWith(".ts")) continue;
            const path=join(root,name), from=layer(path);
            assert.ok(Object.hasOwn(allowed,from),path);
            const source=readFileSync(path,"utf8");
            for (const [,ref] of source.matchAll(/\bfrom\s+["']([^"']+)["']/g)) {
                const message=path+" imports "+ref;
                if (ref.startsWith("@command/")) assert.equal(from,"command",message);
                if (!ref.startsWith(".")) {
                    if (["tree","printer","runtime"].includes(from)) assert.match(ref,/^@(platform|base)\//,message);
                    continue;
                }
                const file=join(dirname(path),ref.replace(/\.js$/,"").concat(".ts"));
                assert.ok(existsSync(file),message);
                const to=layer(file);
                assert.ok(to===from || allowed[from].includes(to),message);
            }
        }
    }
});
