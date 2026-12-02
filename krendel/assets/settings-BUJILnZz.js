const e=`import { activateTheme, codemirrorSettings, compartments, extensions, parseBooleans } from '@strudel/codemirror'
import { isLight, themeNames } from './themes.js'

// The editor's own settings are Strudel's, one for each of its extensions: the editor reads them as it starts, and
// Strudel keeps them in the browser, under its key \`codemirror-settings\`. The page keeps the rest.
const isEditorSetting = name => Object.hasOwn(extensions, name)
const savedSettings = 'krendel.settings'
const defaults = { chip: 'ay', clock: '1773400', output: '', fontFamily: '', fontSize: '15', panel: 'left' }

// The page and the piano roll take the theme's colors, and a theme can have colors of its own for them: style.css
// has them for the class \`light\` and for the attribute \`data-theme\`.
function setPageTheme(name) {
    document.documentElement.classList.toggle('light', isLight(name))
    document.documentElement.dataset.theme = name
}

/** The settings tab in \`form\`. It applies a change to the editor and the page itself, then passes each change to
    \`onChange(name, value)\`. Returns the settings, which it keeps up to date. */
export function showSettings(form, editor, onChange) {
    let values = { ...defaults }
    try {
        values = { ...values, ...JSON.parse(localStorage.getItem(savedSettings)) }
    } catch {} // storage may be blocked or hold something else
    const { elements } = form
    elements.theme.append(...themeNames.map(name => new Option(name, name)))
    const editorValues = codemirrorSettings.get()
    setPageTheme(editorValues.theme)
    for (const field of elements) {
        if (!field.name) continue
        const value = isEditorSetting(field.name) ? parseBooleans(editorValues[field.name]) : values[field.name]
        if (field.type === 'checkbox') field.checked = value
        else if (field.type === 'radio') field.checked = field.value === value
        else field.value = value
    }
    showTabIndentation(elements, editorValues.keybindings)
    // A kept font that Krendel no longer has reads as none.
    if (elements.fontFamily.selectedIndex < 0) values.fontFamily = elements.fontFamily.value = ''
    setFontFamily(editor, values.fontFamily)
    setFontSize(editor, values.fontSize)
    setPanel(form, values.panel)
    sizePanel(form.closest('main'), values)
    void listOutputs(form, values.output)
    navigator.mediaDevices?.addEventListener('devicechange', () => listOutputs(form, values.output))
    form.querySelector('#outputNames').addEventListener('click', () => showOutputNames(form, values.output))
    form.querySelector('#restoreDefaults').addEventListener('click', restoreDefaults)

    // The font size has a slider and a box with the same number, and the code takes it as the slider moves.
    form.addEventListener('input', ({ target: field }) => {
        if (field.name !== 'fontSize' || !field.checkValidity()) return
        for (const other of elements.fontSize) other.value = field.value
        setFontSize(editor, field.value)
    })
    form.addEventListener('change', ({ target: field }) => {
        if (!field.checkValidity()) return
        const value = field.type === 'checkbox' ? field.checked : field.value
        if (isEditorSetting(field.name)) {
            codemirrorSettings.set({ ...codemirrorSettings.get(), [field.name]: value })
            editor.dispatch({ effects: compartments[field.name].reconfigure(extensions[field.name](value)) })
            if (field.name === 'theme') {
                activateTheme(value)
                setPageTheme(value)
            }
            if (field.name === 'keybindings') showTabIndentation(elements, value)
        } else {
            values[field.name] = value
            try {
                localStorage.setItem(savedSettings, JSON.stringify(values))
            } catch {}
            if (field.name === 'fontFamily') setFontFamily(editor, value)
            if (field.name === 'fontSize') setFontSize(editor, value)
            if (field.name === 'panel') setPanel(form, value)
        }
        onChange(field.name, value)
    })
    return values
}

/** The code's font: a family of fonts.css, or the page's monospace for none. */
function setFontFamily(editor, family) {
    editor.dom.style.setProperty('--code-font', family ? \`"\${family}", var(--mono)\` : 'var(--mono)')
    const loaded = family ? document.fonts.load(\`16px "\${family}"\`) : Promise.resolve()
    void loaded.then(() => remeasure(editor))
}

function setFontSize(editor, size) {
    editor.dom.style.setProperty('--code-size', \`\${size}px\`)
    remeasure(editor)
}

/** Makes the editor measure its text again: it keeps the lines' heights and a character's width, and maps a click
    to a line by them, so after a new font or size a click would land on the wrong line. */
function remeasure(editor) {
    // ponytail: CodeMirror has no public call for this. It sets this internal flag itself once the page's first fonts
    // load; if a new version renames it, this does nothing and the bug returns.
    editor.viewState.mustMeasureContent = 'refresh'
    editor.requestMeasure()
}

/** VS Code keys indent with Tab whatever the setting, so with them its box is checked and can't change. The setting
    stays as it was for the other keys. */
function showTabIndentation(elements, keys) {
    const box = elements.isTabIndentationEnabled
    box.disabled = keys === 'vscode'
    box.checked = box.disabled || parseBooleans(codemirrorSettings.get().isTabIndentationEnabled)
}

/** Puts the panel of help and settings on the left of the code, on its right or under it. */
function setPanel(form, side) {
    form.closest('main').dataset.panel = side
}

/** The panel's width, or its height under the code: \`values.panelSize\` in pixels, or the CSS's default without it.
    A drag of the panel's edge or its arrow keys change it, and the browser keeps it with the other settings. */
function sizePanel(main, values) {
    const splitter = main.querySelector('.splitter')
    const apply = size => {
        values.panelSize = Math.max(200, Math.round(size))
        main.style.setProperty('--panel-size', \`\${values.panelSize}px\`)
    }
    const save = () => {
        try {
            localStorage.setItem(savedSettings, JSON.stringify(values))
        } catch {}
    }
    if (values.panelSize) apply(values.panelSize)
    // The size from the edge of \`main\` on the panel's side to the pointer.
    const sizeAt = event => {
        const box = main.getBoundingClientRect()
        const side = main.dataset.panel
        return side === 'bottom' ? box.bottom - event.clientY : side === 'right' ? box.right - event.clientX : event.clientX - box.left
    }
    splitter.addEventListener('pointerdown', event => {
        splitter.setPointerCapture(event.pointerId)
        const move = moved => apply(sizeAt(moved))
        splitter.addEventListener('pointermove', move)
        splitter.addEventListener('lostpointercapture', () => {
            splitter.removeEventListener('pointermove', move)
            save()
        }, { once: true })
    })
    splitter.addEventListener('keydown', event => {
        const grow = { left: ['ArrowRight', 'ArrowLeft'], right: ['ArrowLeft', 'ArrowRight'],
            bottom: ['ArrowUp', 'ArrowDown'] }[main.dataset.panel].indexOf(event.key)
        if (grow < 0) return
        event.preventDefault()
        const aside = splitter.parentElement
        const now = main.dataset.panel === 'bottom' ? aside.offsetHeight : aside.offsetWidth
        apply(now + (grow === 0 ? 24 : -24))
        save()
    })
}

/** Forgets the page's settings and the editor's, then reloads the page, which starts with the defaults: themes.js
    sets Krendel's theme when Strudel has kept no settings. */
function restoreDefaults() {
    if (!confirm('Restore the default settings? The page reloads, and a playing pattern stops.')) return
    try {
        localStorage.removeItem(savedSettings)
        localStorage.removeItem('codemirror-settings')
    } catch {}
    location.reload()
}

/** Fills the output menu. A browser that can't choose an output for Web Audio gets only the default. */
async function listOutputs(form, selected) {
    const menu = form.elements.output
    const choosable = typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype
    const devices = choosable ? await navigator.mediaDevices.enumerateDevices() : []
    // The browser's "default" is the system's, which the first option already is.
    const outputs = devices.filter(device => device.kind === 'audiooutput' && device.deviceId !== 'default')
    menu.replaceChildren(
        new Option(choosable ? 'System default' : 'System default: this browser has no choice', ''),
        ...outputs.map((device, index) => new Option(device.label || \`Output \${index + 1}\`, device.deviceId)),
    )
    menu.value = outputs.some(device => device.deviceId === selected) ? selected : ''
    menu.disabled = !choosable
    // Without the microphone's permission, a browser hides the devices' names.
    form.querySelector('#outputNames').hidden = !outputs.some(device => !device.label)
}

async function showOutputNames(form, selected) {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        for (const track of stream.getTracks()) track.stop()
    } catch {} // refused: the names stay hidden
    await listOutputs(form, selected)
}
`;export{e as default};
