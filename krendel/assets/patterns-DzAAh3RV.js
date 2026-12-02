const e=`// The patterns tab, as Strudel's: the codes the browser keeps, one of them in the editor. Storage may be blocked: then
// the patterns last as long as the page.
const savedPatterns = 'krendel.patterns'
const savedActive = 'krendel.pattern'
const oldCode = 'krendel.code' // the one code that versions before 0.10 kept

function read(key) {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}
function write(key, value) {
    try {
        localStorage.setItem(key, value)
    } catch {}
}

/** A pattern's name in the list: its \`// @title\`, or the time it was made. */
export function patternTitle({ id, code }) {
    return code.match(/^\\s*\\/\\/\\s*@title\\s+(.+)$/m)?.[1].trim() || new Date(id).toLocaleString()
}

/** The codes in an imported file: an export's JSON list of patterns, or the file's text as one code. */
export function importedCodes(text) {
    try {
        const list = JSON.parse(text)
        if (Array.isArray(list) && list.every(p => typeof p?.code === 'string')) return list.map(p => p.code)
    } catch {}
    return [text]
}

/** The kept patterns, newest first, and which one the editor has. With none kept, it starts with \`example\`. */
export class Patterns {
    constructor(example) {
        this.example = example
        try {
            this.list = JSON.parse(read(savedPatterns)) ?? []
        } catch {
            this.list = []
        }
        if (!this.list.length) this.add(read(oldCode) || example)
        this.activeId = this.list.find(p => p.id === Number(read(savedActive)))?.id ?? this.list[0].id
    }

    get active() {
        return this.list.find(p => p.id === this.activeId)
    }

    /** Adds a pattern at the top of the list and makes it the active one. */
    add(code) {
        const id = Math.max(Date.now(), ...this.list.map(p => p.id + 1))
        this.list.unshift({ id, code })
        this.activeId = id
        this.keep()
    }

    /** The editor's code is the active pattern's. */
    save(code) {
        this.active.code = code
        this.keep()
    }

    select(id) {
        this.activeId = id
        this.keep()
    }

    /** Deletes the active pattern and picks the next one, or the example when none is left. */
    delete() {
        const index = this.list.indexOf(this.active)
        this.list.splice(index, 1)
        if (!this.list.length) this.add(this.example)
        else this.select(this.list[Math.min(index, this.list.length - 1)].id)
    }

    deleteAll() {
        this.list = []
        this.add(this.example)
    }

    keep() {
        write(savedPatterns, JSON.stringify(this.list))
        write(savedActive, String(this.activeId))
        this.onChange?.()
    }
}

/** The tab in \`panel\`: a search, the actions and the list. \`load(code)\` puts a code in the editor. */
export function showPatterns(panel, patterns, load) {
    const search = Object.assign(document.createElement('input'), { type: 'search', placeholder: 'Search…' })
    search.setAttribute('aria-label', 'Search patterns')
    const file = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,.txt,.js', multiple: true, hidden: true })
    const actions = document.createElement('div')
    actions.className = 'actions'
    const list = document.createElement('ul')
    panel.append(search, actions, list, file)

    const change = action => () => {
        action()
        load(patterns.active.code)
    }
    const buttons = {
        new: change(() => patterns.add('')),
        duplicate: change(() => patterns.add(patterns.active.code)),
        delete: change(() => confirm(\`Delete \${patternTitle(patterns.active)}?\`) && patterns.delete()),
        import: () => file.click(),
        export: () => {
            const link = document.createElement('a')
            link.href = URL.createObjectURL(new Blob([JSON.stringify(patterns.list, null, 2)], { type: 'application/json' }))
            link.download = \`krendel-patterns-\${new Date().toISOString().slice(0, 10)}.json\`
            link.click()
            URL.revokeObjectURL(link.href)
        },
        'delete-all': change(() => confirm('Delete all the patterns?') && patterns.deleteAll()),
    }
    for (const [name, action] of Object.entries(buttons)) {
        const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name })
        button.addEventListener('click', action)
        actions.append(button)
    }
    file.addEventListener('change', async () => {
        const codes = (await Promise.all(Array.from(file.files, f => f.text()))).flatMap(importedCodes)
        file.value = ''
        if (!codes.length) return
        for (const code of codes.reverse()) patterns.add(code) // the file's first ends at the top
        load(patterns.active.code)
    })

    function render() {
        const query = search.value.toLowerCase()
        list.replaceChildren(...patterns.list
            .filter(p => !query || p.code.toLowerCase().includes(query) || patternTitle(p).toLowerCase().includes(query))
            .map(pattern => {
                const item = document.createElement('li')
                const button = Object.assign(document.createElement('button'), { type: 'button', textContent: patternTitle(pattern) })
                if (pattern.id === patterns.activeId) button.setAttribute('aria-current', 'true')
                button.addEventListener('click', change(() => patterns.select(pattern.id)))
                item.append(button)
                return item
            }))
    }
    search.addEventListener('input', render)
    patterns.onChange = render
    render()
}
`;export{e as default};
