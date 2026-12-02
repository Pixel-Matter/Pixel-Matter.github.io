const e=`import { codemirrorSettings, settings as themeColors, themes } from '@strudel/codemirror'
import { zxSpectrumThemes } from './zx-spectrum-theme.js'

// The editor's themes are Strudel's, and this module adds to them before the editor starts with the one kept in
// the browser. Strudel's activateTheme() sets a theme's colors as CSS variables, --background, --foreground,
// --muted, --lineHighlight and so on, and the page takes its colors from them, as strudel.cc does: style.css.

// strudel.cc has newer themes than @strudel/codemirror 1.3.0, the last release: each has a \`muted\` color, and three
// have a new foreground. Most themes' muted is their foreground at 0x50, which style.css derives; these are the
// others, from Strudel's main branch on 2026-11-22. ponytail: delete these with a release that has them.
const upstream = {
    materialLight: { foreground: '#6182B8' },
    tokyoNight: { foreground: '#f8fcf9' },
    tokyoNightStorm: { foreground: '#f9f2f9' },
    CutiePi: { gutterBackground: '#fee1ff', light: true },
    archBtw: { muted: 'rgba(113, 208, 250, .4)' },
    atomone: { muted: 'hsl(220, 14%, 41%)' },
    bluescreenlight: { muted: 'rgba(255, 255, 255,.3)' },
    fruitDaw: { muted: 'rgb(83, 101, 102)' },
    sonicPink: { muted: '#ffffff30' },
}
for (const [name, colors] of Object.entries(upstream)) Object.assign(themeColors[name], colors)

// Strudel's default theme keeps Krendel's background behind the code and its line numbers, as style.css its page.
Object.assign(themeColors.strudelTheme, { lineBackground: '#121816b8', gutterBackground: '#121816b8' })

for (const [name, { theme, settings }] of Object.entries(zxSpectrumThemes)) {
    themes[name] = theme
    themeColors[name] = settings
}

// Krendel's default theme, for a browser that has kept no editor settings: Strudel keeps them under this key.
function keptEditorSettings() {
    try {
        return localStorage.getItem('codemirror-settings') !== null
    } catch {
        return true // storage is blocked, and Strudel's default stays
    }
}
if (!keptEditorSettings()) codemirrorSettings.set({ ...codemirrorSettings.get(), theme: 'zxSpectrumNight' })

/** The themes' names, Krendel's first. */
export const themeNames = [
    ...Object.keys(zxSpectrumThemes), ...Object.keys(themes).filter(name => !zxSpectrumThemes[name]),
]

/** Whether a theme is light. Two light themes lack Strudel's flag. */
export const isLight = name => Boolean(themeColors[name]?.light || /light|white/i.test(name))
`;export{e as default};
