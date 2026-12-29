export const sources = ["**/*.{ts,mts,js,mjs,cjs}"];

export const excluded = [
    // Test inputs with exact source positions, source maps or byte comparisons.
    "**/test/cases/corpus/**",
    "**/test/programs/corpus/**",
    "**/test/fixtures/**",
    "compilers/*/test/reader/**/*.{ts,js}",
    "libs/**/test/cases/**/*.{ts,js}",
    "libs/**/test/refused/**/*.ts",
    "libs/test/contracts/language/**",
    "libs/test/contracts/refusals/**",
    "compilers/shared/test/platform/list.test.ts",

    // The bootstrap and declaration tests read parameter lists directly.
    "compilers/shared/bootstrap/host.d.ts",
    "compilers/*/build/target.d.ts",
    "compilers/js/src/index.ts",

    // The guide quotes these five files. Architecture tests read spellings
    // and the owner probes extract the node unions from the written text.
    "compilers/shared/src/base/identity/{id,table}.ts",
    "compilers/shared/src/core/bodies/walk.ts",
    "compilers/shared/src/core/operations/operation.ts",
    "compilers/shared/src/flow/facts.ts",
    "compilers/shared/src/syntax/nodes/{production,type-syntax,statement,declaration,expression}.ts",
    "compilers/shared/src/names/declarations/standard.ts",
    "compilers/shared/src/types/domains/domains.ts",
    "compilers/shared/src/diagnostics/{codes,input}.ts",
    "cli/command/src/output/messages.ts",

    // Generator outputs. Edit the generators instead.
    "compilers/shared/src/syntax/tokens/name-rows.ts",
    "libs/common/src/{patterns,text,url}/data.ts",
    "libs/common/src/http2/tables.ts",
    "libs/common/src/readline/widths.ts",
    "libs/common/src/text/indexes.ts",

    // Reviewed native bytes and the inventory read back as JSON from Git.
    "compilers/shared/bootstrap/node.mjs",
    "libs/platform/js/src/native/**",
    "compilers/rust/test/architecture/native.test.mjs",
];

export default {
    arrowParens: "avoid",
    printWidth: 120,
    quoteProps: "preserve",
    tabWidth: 4,
};
