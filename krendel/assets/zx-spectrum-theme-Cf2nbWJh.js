const t=`import { tags as t } from '@lezer/highlight'
import { createTheme } from '@strudel/codemirror/themes/theme-helper.mjs'

// The ZX Spectrum's 15 colors: each of seven at 205 of 255, and BRIGHT at 255, and black.
const black = '#000000'
const dim = {
    blue: '#0000cd', red: '#cd0000', magenta: '#cd00cd', green: '#00cd00',
    cyan: '#00cdcd', yellow: '#cdcd00', white: '#cdcdcd',
}
const bright = {
    blue: '#0000ff', red: '#ff0000', magenta: '#ff00ff', green: '#00ff00',
    cyan: '#00ffff', yellow: '#ffff00', white: '#ffffff',
}

// Black paper, built as Strudel's teletext theme is. Blue is too dark for text on black, so it is the paper of
// the selection and the current line.
const nightSettings = {
    background: black,
    lineBackground: \`\${black}40\`, // as teletext's: the blue lines show through
    foreground: dim.white,
    caret: bright.red,
    selection: dim.blue,
    selectionMatch: \`\${bright.blue}80\`,
    lineHighlight: \`\${bright.blue}40\`,
    gutterBackground: 'transparent',
    gutterForeground: \`\${dim.white}99\`,
}

// White paper, with the ink of red, magenta, blue and black, as Eclipse's, GitHub's and Xcode's light themes have
// theirs, and comments in green, as the night's are. On white paper BRIGHT red and magenta are too pale for text,
// so they mark only the caret and errors.
const daySettings = {
    light: true,
    background: dim.white,
    lineBackground: \`\${dim.white}40\`,
    foreground: black,
    caret: bright.red,
    selection: \`\${bright.blue}40\`,
    selectionMatch: \`\${bright.magenta}40\`,
    lineHighlight: \`\${dim.blue}1a\`,
    gutterBackground: 'transparent',
    gutterForeground: \`\${black}99\`,
}

/** Krendel's themes, by name, each with its settings as Strudel's are. */
export const zxSpectrumThemes = {
    zxSpectrumNight: {
        settings: nightSettings,
        theme: createTheme({
            theme: 'dark',
            settings: nightSettings,
            styles: [
                { tag: t.labelName, color: bright.red, fontWeight: 'bold' },
                { tag: t.keyword, color: bright.magenta, fontWeight: 'bold' },
                { tag: [t.atom, t.bool], color: dim.magenta },
                { tag: t.operator, color: bright.green },
                { tag: t.variableName, color: dim.white },
                { tag: [t.definition(t.variableName), t.special(t.variableName)], color: bright.white, fontWeight: 'bold' },
                { tag: t.propertyName, color: dim.cyan }, // methods
                { tag: t.number, color: bright.cyan },
                { tag: [t.string, t.special(t.string)], color: bright.yellow }, // mini-notation
                { tag: t.comment, color: dim.green },
                { tag: [t.bracket, t.punctuation, t.unit], color: dim.yellow },
                { tag: [t.typeName, t.className, t.tagName, t.meta, t.attributeName], color: dim.red },
                { tag: t.invalid, color: bright.red },
            ],
        }),
    },
    zxSpectrumDay: {
        settings: daySettings,
        theme: createTheme({
            theme: 'light',
            settings: daySettings,
            styles: [
                { tag: t.labelName, color: dim.red, fontWeight: 'bold' },
                { tag: t.keyword, color: dim.red, fontWeight: 'bold' },
                { tag: [t.atom, t.bool], color: dim.magenta },
                { tag: [t.operator, t.variableName, t.bracket, t.punctuation, t.unit], color: black },
                { tag: [t.definition(t.variableName), t.special(t.variableName)], color: black, fontWeight: 'bold' },
                { tag: t.propertyName, color: dim.magenta }, // methods
                { tag: t.number, color: dim.blue },
                { tag: [t.string, t.special(t.string)], color: dim.blue }, // mini-notation
                { tag: t.comment, color: dim.green },
                { tag: [t.typeName, t.className, t.tagName, t.meta, t.attributeName], color: dim.magenta },
                { tag: t.invalid, color: bright.red },
            ],
        }),
    },
}
`;export{t as default};
