const e=`import { tokenizer } from 'acorn'

/** The offset in \`text\` of the first frame of \`stack\` that is in code made by \`Function\`, whose body's first
    line has \`prefix\` characters before \`text\`. Undefined for a stack without one.
    ponytail: reads V8's stacks. Safari's have no column, and Firefox's are untested: then no place is shown. */
export function stackOffset(stack, text, prefix) {
    const frame = /<anonymous>:(\\d+):(\\d+)/.exec(stack ?? '')
    if (!frame) return undefined
    const lines = text.split('\\n')
    const line = frame[1] - 3 // \`Function\` puts two lines before its body
    const column = frame[2] - 1 - (line === 0 ? prefix : 0)
    if (!(line >= 0 && line < lines.length && column >= 0)) return undefined
    return lines.slice(0, line).reduce((sum, each) => sum + each.length + 1, 0) + column
}

const tokens = code => [...tokenizer(code, { ecmaVersion: 'latest' })]
const same = (a, b) => a.type === b.type && a.value === b.value

/** The \`{ from, to }\` in \`source\` of the token at \`offset\` of \`output\`, the code the transpiler made of it. The
    transpiler formats the code anew, and keeps the order of its names: the token is the same one by count.
    Undefined if the transpiler added or dropped such tokens, or there is no token there. */
export function sourceRange(source, output, offset) {
    try {
        const made = tokens(output)
        let at = made.find(token => token.start <= offset && offset < token.end)
        // V8 has a failed \`.name\` at its dot, and some errors at their statement, which may begin with the
        // \`return\` the transpiler adds: the token after is the one.
        if (at && ['.', 'return'].includes(at.type.label)) at = made[made.indexOf(at) + 1]
        if (!at) return undefined
        const written = tokens(source).filter(token => same(token, at))
        const twins = made.filter(token => same(token, at))
        if (written.length !== twins.length) return undefined
        const { start, end } = written[twins.indexOf(at)]
        return { from: start, to: end }
    } catch {
        return undefined
    }
}

// What \`safeEval\` in @strudel/core's evaluate.mjs puts before the transpiler's output.
const EVAL_PREFIX = '"use strict";return ((async ()=>{'.length

/** Where in the code an \`error\` of its evaluation is, as \`{ from, to }\`, or undefined. \`transpiled\` is the
    \`{ source, output }\` of the last transpiling, without an output if the source didn't parse. */
export function errorRange(error, { source, output } = {}) {
    if (source === undefined) return undefined
    if (output === undefined) { // the parser's error has its place
        return Number.isInteger(error?.pos) ? { from: error.pos, to: Math.min(error.pos + 1, source.length) } : undefined
    }
    const offset = error?.outputOffset ?? stackOffset(error?.stack, output, EVAL_PREFIX)
    return offset === undefined ? undefined : sourceRange(source, output, offset)
}
`;export{e as default};
