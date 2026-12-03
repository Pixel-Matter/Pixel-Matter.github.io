const e=`import * as strudel from '@strudel/core'
import * as mini from '@strudel/mini'
import * as tonal from '@strudel/tonal'
import { transpiler } from '@strudel/transpiler'
import { extensions, flash, initEditor, updateMiniLocations, highlightMiniLocations } from '@strudel/codemirror'
import { marked } from 'marked'
import { ChipAudio, loadEngineModule } from './audio.js'
import { controls } from './controls.js'
import { encodePsg, encodeWav, renderChip } from './export.js'
// The worklet imports rule.js, so the build has to bundle it: as a file by itself it would lose the import.
import processorUrl from './processor.js?worker&url'
import { Scheduler } from './scheduler.js'
import { showSettings } from './settings.js'
import { Patterns, showPatterns } from './patterns.js'
import {
    checkPeriods, highestPitch, instrumentNames, lowestPitch, noteSound, playedPitch, tonePitches, withInstrument,
} from './sound.js'
import { ScoreView, showInstruments } from './score-view.js'
import { errorRange, stackOffset } from './locate.js'
import { RULE_PREFIX } from './rule.js'
import { setDiagnostics } from '@codemirror/lint'
import { docTooltip, loadReferenceDocs, showReference } from './reference.js'
import help from './help.md?raw'
import logo from './icon.svg?raw'
import { version } from './package.json'
import './fonts.css'
import './style.css'

const example = \`// An instrument is a function that sets controls. Times inside a note are in seconds.
setfps(50) // frames a second: a note starts on a frame, and its sound moves a step each frame
setfpb(24) // the tempo: 24 frames in a beat, which is 125 bpm, and four beats in a cycle
const f = 1 / fps          // a frame, to count times in
const A = 0, B = .5, C = 1 // pan picks the chip channel

// T, N and E switch the tone, the noise and the chip's envelope, as tone(), noise() and envelope() do
const triBass = p => p.T(0).E(1).envdrive(1).envshape("tri") // the envelope alone, at the note's pitch
const envPitch = p => p.T(0).envdrive(1).envshape("tri")     // sets the envelope's pitch, takes no channel
// a triad in scale steps from the root
const pad = p => p.decay(25*f).sustain(.3).orn("0:2:4").ornstep(3*f).prio(1)
const lead = p => p.N(1).noisehold(2*f).decay(6*f).sustain(.6)
  .penv(12).pdecay(3*f).vib(6).vibmod(.3).vibdelay(8*f).prio(1)
const bendLead = p => lead(p).penv(-5).pdecay(12*f)

// instrument() names controls for s("name"). A drum has its own note and the highest priority.
// The kick is a tracker sample: a list has a value for each frame, here the tone's period and the volume.
instrument("kick", period("512:768:1024:1152:1152:1280:1408:1536:1664")
  .vol("15:14:12:10:8:6:4:2:1:0").N(1).noisehold(f).noiseperiod(8).prio(2))
instrument("snare", note("a3").penv(12).pdecay(2*f).N(1).noiseperiod(8).decay(7*f).prio(2))
instrument("hat", note("c6").T(0).N(1).noiseperiod(1).decay(2*f).prio(2))

const bass2 = note("g1 ~ g1 g1 a1 ~ a1 f#1")

// Each $: starts a part, and the parts play together. _$: mutes a part, and S$: plays it alone.
$: cat(
  triBass(note("b1 ~ b1 b1 ~ b1 d2 e2")),
  // a square tone through the envelope, which sounds a fifth below it
  stack(envPitch(bass2), bass2.transpose(7).E(1))
).pan(B) // no prio, so the lowest priority: a drum takes this channel while it sounds
$: s("kick hat snare ~ kick kick snare hat").pan(B)
$: pad(n("<[0 5 3 4] [0@3 3 4@2 6@2]>").scale("B3:minor")).pan(A)
$: cat(
  lead(n("4 ~ 7 6 4 ~ 2 ~")),
  bendLead(n("4 6 ~ 7@2 9 ~ 8"))
).scale("B4:minor").pan(C)\`

const ui = Object.fromEntries(
    ['editor', 'play', 'playLabel', 'stopLabel', 'update', 'share', 'status', 'error', 'legend', 'score', 'ownership',
        'help', 'patterns', 'reference', 'referenceTab', 'settings', 'chipSettings', 'export', 'exportStatus']
        .map(id => [id, document.getElementById(id)]),
)
for (const el of document.querySelectorAll('.version')) el.textContent = version
document.querySelector('.logo').innerHTML = logo // inline, so that the page's CSS can color it
const engine = new ChipAudio(processorUrl)
const view = new ScoreView(ui.score, ui.ownership)
showInstruments(ui.legend, instrumentNames({}))
// The panel shows help.md, with its headings a level under the page's.
marked.use({ walkTokens: token => { if (token.type === 'heading') token.depth++ } })
ui.help.innerHTML = marked.parse(help)
// The panel's tabs: the help, the patterns, the reference, the settings and the export.
const tabs = document.querySelectorAll('[role=tab]')
for (const tab of tabs) {
    tab.addEventListener('click', () => {
        for (const other of tabs) {
            other.setAttribute('aria-selected', other === tab)
            document.getElementById(other.getAttribute('aria-controls')).hidden = other !== tab
        }
    })
}

const defaultFps = 50 // a ZX Spectrum's frames
let defining // what the code under evaluation has set so far: its instruments, frame rate and tempo in frames

/** \`instrument("hat", note("c6").noise(1).decay(.04))\` in a pattern's code: \`s("hat")\` then plays notes with
    these controls. The controls are a pattern's, or what a function such as \`p => p.noise(1)\` sets.
    @tags instrument
    @param {string} name one word, for \`s("name")\`
    @param {Pattern | function} definition the controls of its notes
    @example
    instrument("hat", note("c6").T(0).N(1).noiseperiod(1).decay(2 / fps).prio(2))
    $: s("hat*8") */
function instrument(name, definition) {
    // The transpiler turns a double-quoted name into a pattern: of two words if the name has a space.
    const [word, ...more] = name instanceof strudel.Pattern ? name.firstCycleValues : [name]
    const pattern = typeof definition === 'function' ? definition(strudel.pure({})) : definition
    const [controls] = pattern instanceof strudel.Pattern ? pattern.firstCycleValues : []
    if (typeof word !== 'string' || !/^\\w+$/.test(word) || more.length || typeof controls !== 'object') {
        throw new Error('instrument("name", note("c2").decay(.1)) takes a one-word name and the controls of its notes')
    }
    defining.instruments[word] = controls
}

/** \`setfps(50)\` in a pattern's code: how many times a second the chip's sound changes. A note starts on a frame,
    and its envelopes, ornament and tables move a step each frame. The code reads the rate as \`fps\`; it is 50 without
    the call.
    @tags tempo
    @param {number} rate whole frames a second, 1 to 1000
    @example
    setfps(50)
    const f = 1 / fps // a frame, to count times in
    $: note("c4").decay(7*f) */
function setfps(rate) {
    if (!Number.isInteger(rate) || rate < 1 || rate > 1000) {
        throw new Error('setfps(50) takes a whole number of frames a second, from 1 to 1000')
    }
    defining.fps = globalThis.fps = rate
}

/** \`setfpb(24)\` in a pattern's code: the tempo as the frames in a beat, so that beats and their even parts start
    on frames. A cycle has four beats unless \`beats\` says otherwise.
    @tags tempo
    @param {number} frames whole frames in a beat
    @param {number} beats beats in a cycle, 4 unless set
    @example
    setfpb(24) // 125 bpm at 50 frames a second */
function setfpb(frames, beats = 4) {
    if (!Number.isInteger(frames) || frames < 1 || !(beats > 0 && beats < Infinity)) {
        throw new Error('setfpb(24) takes a whole number of frames in a beat, then the beats in a cycle if not 4')
    }
    defining.cycleFrames = frames * beats
}

/** \`allocate((voices, held) => ({ a, b, c }))\` in a pattern's code: the pattern's own rule for which voice has
    each of the chip's channels, in place of the chip's. It runs with the audio, so only its text gets there:
    it can't use the code's variables. The Help tab has the voices' fields.
    @tags channels
    @param {function} rule \`(voices, held) => ({ a, b, c })\`, called every frame
    @example
    allocate(voices => {
      const [a, b, c] = voices.filter(v => v.tone || v.noise || v.envelope).reverse()
      return { a, b, c }
    }) */
function allocate(rule) {
    if (typeof rule !== 'function') {
        throw new Error('allocate((voices, held) => ({ a, b, c })) takes a function that gives the channels their voices')
    }
    defining.allocate = String(rule)
}

// Krendel's functions for a pattern's code. The reference shows the JSDoc comment of each.
const krendelScope = { ...controls, instrument, setfps, setfpb, allocate, fps: defaultFps }
const scope = strudel.evalScope(strudel, mini, tonal, krendelScope)
// The docs load once, for the tab or the editor's tooltip, whichever wants them first.
let docs
const getDocs = () => docs ??= scope.then(() => loadReferenceDocs(Object.keys(krendelScope),
    name => name in globalThis || name in strudel.Pattern.prototype))
ui.referenceTab.addEventListener('click', async () => showReference(ui.reference, await getDocs()), { once: true })
// Strudel's setting for its docs on Ctrl and hover shows the reference's docs, which have Krendel's too.
extensions.isTooltipEnabled = on => (on ? docTooltip(getDocs) : [])
const audioTime = () => engine.currentFrame / engine.sampleRate
let transpiled = {} // the last code the transpiler took, its \`source\`, with the \`output\` it made of it
const transpile = (source, options) => {
    transpiled = { source }
    const result = transpiler(source, options)
    transpiled.output = result.output
    return result
}
const evaluator = strudel.repl({ transpiler: transpile, getTime: audioTime })
const toFrame = seconds => Math.round(seconds * engine.sampleRate)

let tempo = 0.5 // cycles a second: the last evaluated code's, for code that doesn't set it
let starting = false
let stopping = false
let evaluating = false
let nextGeneration = 1
let nextOccurrence = 1
let heardGeneration
let sourceNotes = []
let announcements = []

// The browser keeps the patterns through a reload and a new version of the page.
const patterns = new Patterns(example)

// A shared link has the code in its hash: \`~\` and the id that the share service (share/worker.js) keeps the code
// under, or, without the service, the code's UTF-8, deflated, in URL-safe base64. It opens as a new pattern, on
// load and when a link is pasted into an open page, and the hash goes, so that a reload keeps the edits.
const shareService = import.meta.env.VITE_SHARE_URL
const shareTimeout = 5000
const shareLimit = 32 * 1024 // bytes of UTF-8: share/worker.js has the same limit and refuses more
const piped = (data, stream) => new Response(new Blob([data]).stream().pipeThrough(stream))
async function codeToHash(code) {
    const bytes = new Uint8Array(await piped(code, new CompressionStream('deflate-raw')).arrayBuffer())
    const base64 = btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''))
    return base64.replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '')
}
async function hashToCode(hash) {
    const bytes = Uint8Array.from(atob(hash.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
    return piped(bytes, new DecompressionStream('deflate-raw')).text()
}
async function codeToLink(code) {
    if (shareService) {
        try {
            const signal = AbortSignal.timeout(shareTimeout)
            const response = await fetch(shareService, { method: 'POST', body: code, signal })
            if (response.ok) return '~' + (await response.text())
        } catch {
            // the long link needs no service
        }
    }
    return codeToHash(code)
}
async function linkToCode(hash) {
    if (hash[0] !== '~') return hashToCode(hash)
    const response = await fetch(new URL(hash.slice(1), shareService), { signal: AbortSignal.timeout(shareTimeout) })
    if (!response.ok) throw new Error(response.statusText)
    return response.text()
}
async function loadSharedCode() {
    const hash = location.hash.slice(1)
    if (!hash) return
    history.replaceState(null, '', location.pathname + location.search)
    let code
    try {
        code = await linkToCode(hash)
    } catch {
        return // a broken link leaves the code as it is
    }
    patterns.add(code)
    loadCode(code)
}
function loadCode(code) {
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: code } })
}

const editor = initEditor({
    root: ui.editor,
    initialCode: patterns.active.code,
    onChange: update => {
        if (update.docChanged) patterns.save(update.state.doc.toString())
    },
    onEvaluate: () => {
        playOrUpdate()
        return true
    },
    onStop: () => {
        void stop()
        return true
    },
})
editor.contentDOM.setAttribute('aria-label', 'Strudel pattern source')
showPatterns(ui.patterns, patterns, loadCode)
// The chip's settings take effect with the next Play, the output at once. The piano roll takes the theme's
// colors as it draws, which it does only while playing or after a resize.
const drawScore = () => view.draw(transport.active ? engine.outputFrame : 0, engine.sampleRate || 48000)
const settings = showSettings(ui.settings, editor, (name, value) => {
    if (name === 'output') engine.setOutput(value).catch(showError)
    if (name === 'theme') drawScore()
})
engine.setOutput(settings.output).catch(showError)

/** Shows an error below the code, or none. An error of the code as it is in the editor has its line and column,
    and its place in the code underlined. */
function showError(error) {
    const { doc } = editor.state
    const range = error && doc.toString() === transpiled.source ? errorRange(error, transpiled) : undefined
    const line = range && doc.lineAt(range.from)
    // The parser's message ends with its own line and column, which counts columns from 0.
    const message = (error?.message ?? '').replace(range ? / \\(\\d+:\\d+\\)$/ : '', '')
    ui.error.hidden = !error
    ui.error.textContent = line ? \`\${message} (line \${line.number}:\${range.from - line.from + 1})\` : message
    editor.dispatch(setDiagnostics(editor.state, range ? [{ ...range, severity: 'error', message }] : []))
}

/** Whether the transport button stops: a pattern plays or is about to. */
const isPlaying = () => Boolean(transport.active || starting)

function updateControls() {
    ui.playLabel.hidden = isPlaying()
    ui.stopLabel.hidden = !isPlaying()
    ui.play.disabled = !isPlaying() && (stopping || evaluating)
    ui.update.disabled = !transport.active || evaluating
    ui.chipSettings.disabled = Boolean(transport.active || starting || stopping)
}

/** The engine switches to an entry's notes and frame rate when its first cycle starts. */
function stage(entry) {
    const frame = toFrame(entry.time)
    engine.submit([{
        frame, generation: entry.generation, switch: true, frameRate: entry.fps,
        allocate: entry.allocate, instruments: instrumentNames(entry.instruments),
    }])
    view.cutScoreAt(frame)
    for (const note of sourceNotes) {
        note.end = Math.min(note.end, frame)
    }
    announcements.push({ frame, entry })
}

let commands = []
let batchPending = false

/** The note a hap of \`entry\` plays on a chip at \`chipClock\` Hz, as the fields of the engine's gate command, or
    nothing for a hap that doesn't sound. Throws for controls that the sound can't take. */
function noteOf(hap, entry, chipClock) {
    const { instrument, controls } = withInstrument(hap.value ?? {}, entry.instruments)
    const { note, gain = 1, velocity = 1, color } = controls
    // A period or a frequency is the pitch, and its first frame's is the note's on the piano roll.
    const [first, ...later] = tonePitches(controls, chipClock)
    if (note === undefined && first === undefined) return
    const pitch = playedPitch(controls,
        first ?? (typeof note === 'number' ? note : strudel.noteToMidi(note)), chipClock)
    // A list of gains is a table, which the engine applies frame by frame.
    const level = Math.max(0, Math.min(1, Number(velocity) * (Array.isArray(gain) ? 1 : Number(gain))))
    if (!(level > 0)) return
    const detune = Array.isArray(controls.detune) ? 0 : Number(controls.detune) || 0
    checkPeriods(controls, [pitch, ...later.map(tone => tone + detune)], chipClock)
    // A noise alone has no period to check, and the engine takes no pitch beyond these.
    if (!Number.isFinite(pitch) || pitch < lowestPitch || pitch > highestPitch) return
    const sound = noteSound(controls, { pitch, scale: hap.context.scale, fps: entry.fps, clock: chipClock })
    return { instrument, pitch, velocity: level, sound, color }
}

function scheduleNote(hap, entry, targetSeconds, durationSeconds, cutoffSeconds) {
    if (!(durationSeconds > 0) || !Number.isFinite(durationSeconds)) return
    let played
    try {
        played = noteOf(hap, entry, engine.chipClock)
    } catch (error) {
        showError(error)
        return
    }
    if (!played) return
    const { sound, ...heard } = played

    const frame = toFrame(targetSeconds)
    const offFrame = Math.max(frame + 1, toFrame(targetSeconds + durationSeconds))
    const cutoff = toFrame(cutoffSeconds)
    if (frame >= cutoff) return
    const { generation } = entry
    const occurrence = nextOccurrence++
    const event = { frame, generation, occurrence, ...heard }
    commands.push({ ...event, gate: true, sound })
    if (offFrame < cutoff) commands.push({ ...event, frame: offFrame, gate: false })
    const scheduled = { ...event, end: Math.min(offFrame, cutoff), hap }
    view.addNote(scheduled)
    sourceNotes.push(scheduled)
    if (sourceNotes.length > 2048) sourceNotes.shift()

    if (!batchPending) {
        batchPending = true
        queueMicrotask(() => {
            batchPending = false
            const batch = commands
            commands = []
            batch.sort((a, b) => a.frame - b.frame || Number(a.gate) - Number(b.gate))
            if (transport.active && batch.length) engine.submit(batch)
        })
    }
}

// Not queryArc, which hides a pattern's error.
const query = (entry, begin, end) => entry.pattern.query(new strudel.State(new strudel.TimeSpan(begin, end),
    { _cps: entry.cps, cyclist: 'cyclist' }))
const transport = new Scheduler({ getTime: audioTime, query, onSwitch: stage, onNote: scheduleNote, onError: showError })

async function evaluate() {
    flash(editor) // as Strudel's editor does, unless its setting turns the flash off
    const code = editor.state.doc.toString()
    await scope
    evaluator.setCps(tempo)
    const defined = defining = { instruments: {}, fps: globalThis.fps = defaultFps }
    const pattern = await evaluator.evaluate(code, false)
    transpiled.allocate = defined.allocate
    if (!pattern) throw evaluator.state.evalError ?? new Error('Pattern evaluation failed')
    // setfpb counts the tempo in frames, whichever of it and setfps the code calls first.
    const cps = defined.cycleFrames ? defined.fps / defined.cycleFrames : evaluator.scheduler.cps
    if (!Number.isFinite(cps) || cps <= 0) throw new Error('Tempo must be a positive number')
    tempo = cps
    return {
        pattern, code, cps, locations: evaluator.state.miniLocations, generation: nextGeneration++,
        instruments: defined.instruments, fps: defined.fps, allocate: defined.allocate,
    }
}

let transportToken = 0

async function play() {
    if (transport.active || starting || stopping || evaluating) return
    const token = ++transportToken
    starting = true
    showError()
    ui.status.textContent = 'Starting audio…'
    updateControls()
    try {
        // Call start from the event handler so AudioContext can use the user gesture.
        const audioReady = engine.start({ isYm: settings.chip === 'ym', chipClock: Number(settings.clock) })
        const [entry] = await Promise.all([evaluate(), audioReady])
        if (token !== transportToken) return
        transport.start(entry)
        ui.status.textContent = 'Playing'
    } catch (error) {
        if (token !== transportToken) return
        await stop()
        showError(error)
    } finally {
        if (token === transportToken) {
            starting = false
            updateControls()
        }
    }
}

async function reEvaluate() {
    if (!transport.active || evaluating) return
    const token = transportToken
    evaluating = true
    showError()
    updateControls()
    try {
        const entry = await evaluate()
        if (token !== transportToken) return
        const cycle = transport.replace(entry)
        ui.status.textContent = \`Pattern queued for cycle \${cycle + 1}\`
    } catch (error) {
        if (token === transportToken) showError(error)
    } finally {
        evaluating = false
        updateControls()
    }
}

function playOrUpdate() {
    if (transport.active) void reEvaluate()
    else void play()
}

async function stop() {
    if (!isPlaying()) return
    ++transportToken
    transport.stop()
    heardGeneration = undefined
    starting = false
    commands = []
    sourceNotes = []
    announcements = []
    stopping = true
    view.clear()
    updateMiniLocations(editor, [])
    highlightMiniLocations(editor, 0, [])
    showError()
    ui.status.textContent = 'Stopping…'
    updateControls()
    try {
        await engine.stop()
    } catch (error) {
        showError(error)
    } finally {
        stopping = false
        ui.status.textContent = 'Stopped'
        updateControls()
    }
}

/** The engine's commands for the cycles of \`entry\` from \`begin\` to \`end\`, with a cycle's start counted in samples
    from \`begin\`, and how many samples the cycles last. A note that is still open at the end is cut there. */
function cycleCommands(entry, begin, end, sampleRate, chipClock) {
    const frames = Math.round((end - begin) / entry.cps * sampleRate)
    const commands = []
    for (const hap of query(entry, begin, end)) {
        const seconds = (hap.whole?.begin - begin) / entry.cps
        const duration = hap.duration / entry.cps
        const played = hap.hasOnset() && duration > 0 && Number.isFinite(duration) && noteOf(hap, entry, chipClock)
        if (!played) continue
        const frame = Math.round(seconds * sampleRate)
        const offFrame = Math.max(frame + 1, Math.round((seconds + duration) * sampleRate))
        const occurrence = commands.length + 1
        commands.push({ ...played, frame, occurrence, gate: true })
        if (offFrame < frames) commands.push({ frame: offFrame, occurrence, gate: false })
    }
    commands.sort((a, b) => a.frame - b.frame || Number(a.gate) - Number(b.gate))
    return { commands, frames }
}

function download(bytes, name) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([bytes]))
    link.download = name
    link.click()
    URL.revokeObjectURL(link.href)
}

/** Writes the code's cycles to a file. It stops a playing pattern, since it evaluates the code as Play does. */
async function exportFile() {
    const fields = ui.export.elements
    const [begin, end, sampleRate] = [fields.start, fields.end, fields.sampleRate].map(field => Number(field.value))
    const format = fields.format.value
    await stop()
    if (starting || stopping || evaluating) return
    evaluating = true
    showError()
    ui.exportStatus.textContent = 'Exporting…'
    fields.run.disabled = true
    updateControls()
    try {
        if (!(end > begin)) throw new Error('The end cycle comes after the start cycle')
        const [entry, wasmModule] = await Promise.all([evaluate(), loadEngineModule()])
        // ponytail: the render holds the page, and its samples are all in memory. Render in a Worker, in parts, if
        // longer exports are needed.
        if ((end - begin) / entry.cps > 20 * 60) throw new Error('An export is 20 minutes long at most')
        await new Promise(resolve => setTimeout(resolve, 50)) // the page shows the status first
        const chipClock = Number(settings.clock)
        const { commands, frames } = cycleCommands(entry, begin, end, sampleRate, chipClock)
        const { pcm, psg } = renderChip(wasmModule, {
            sampleRate, isYm: settings.chip === 'ym', chipClock, fps: entry.fps, commands, frames,
            allocate: entry.allocate, instruments: instrumentNames(entry.instruments),
        })
        const stamp = new Date().toISOString().slice(0, 19).replace(/\\D/g, '-')
        const name = \`\${fields.name.value.trim() || \`krendel-\${stamp}\`}.\${format}\`
        download(format === 'psg' ? encodePsg(psg) : encodeWav(pcm, sampleRate), name)
        ui.exportStatus.textContent = format === 'psg' && entry.fps !== 50
            ? \`Exported \${name}. PSG players play 50 frames a second, and this code has \${entry.fps}.\`
            : \`Exported \${name}\`
    } catch (error) {
        ui.exportStatus.textContent = ''
        showError(error)
    } finally {
        evaluating = false
        fields.run.disabled = false
        updateControls()
    }
}

engine.onTrace = ({ traces }) => {
    if (transport.active) for (const record of traces) view.addTrace(record)
}
engine.onStatus = status => {
    if (status.type === 'overflow') {
        showError(new Error('The chip command queue overflowed and released its voices.'))
    } else if (status.type === 'allocate-error') {
        // The rule's source is a part of the transpiler's output, and its error's stack counts from its start.
        const { output, allocate: rule } = transpiled
        const at = rule && stackOffset(status.stack, rule, RULE_PREFIX.length)
        const outputOffset = at === undefined || !output?.includes(rule) ? undefined : output.indexOf(rule) + at
        showError(Object.assign(new Error(status.message), { outputOffset }))
    }
}
engine.onError = showError
ui.play.addEventListener('click', () => (isPlaying() ? stop() : play()))
ui.update.addEventListener('click', reEvaluate)
void loadSharedCode()
addEventListener('hashchange', loadSharedCode)
ui.share.addEventListener('click', async () => {
    const code = editor.state.doc.toString()
    const size = new TextEncoder().encode(code).length
    if (size > shareLimit) {
        showError({ message: \`The code is too long to share: \${Math.ceil(size / 1024)} KB, and the limit is 32 KB.\` })
        return
    }
    showError()
    const url = new URL(location.href)
    url.hash = await codeToLink(code)
    try {
        await navigator.clipboard.writeText(url.href)
        ui.status.textContent = 'Link copied'
    } catch {
        prompt('Copy this link', url.href)
    }
})
ui.export.addEventListener('submit', event => {
    event.preventDefault()
    void exportFile()
})
// Strudel's keys. The editor handles them while it has the focus; this covers the rest of the page.
document.addEventListener('keydown', event => {
    if (event.defaultPrevented || !(event.ctrlKey || event.altKey)) return
    if (event.key === 'Enter') playOrUpdate()
    else if (event.key === '.' || event.code === 'Period') void stop() // Option+. types another character
    else return
    event.preventDefault() // or Enter would also press the focused button
})

let previousFrame = -1
function redraw() {
    const frame = transport.active ? engine.outputFrame : 0
    const rate = engine.sampleRate || 48000
    if (transport.active || frame !== previousFrame) view.draw(frame, rate)
    if (frame !== previousFrame) {
        previousFrame = frame
        let announcement
        while (announcements.length && announcements[0].frame <= frame) {
            announcement = announcements.shift()
        }
        if (announcement) {
            heardGeneration = announcement.entry
            showInstruments(ui.legend, instrumentNames(heardGeneration.instruments))
            updateMiniLocations(editor, heardGeneration.code === editor.state.doc.toString()
                ? heardGeneration.locations : [])
            if (!transport.pending && announcements.length === 0) ui.status.textContent = 'Playing'
        }
        sourceNotes = sourceNotes.filter(note => note.end > frame)
        const haps = editor.state.doc.toString() === heardGeneration?.code
            ? sourceNotes.filter(note => note.frame <= frame && note.generation === heardGeneration.generation)
                .map(note => note.hap)
            : []
        highlightMiniLocations(editor, 0, haps)
    }
    requestAnimationFrame(redraw)
}
const sizeObserver = new ResizeObserver(drawScore)
sizeObserver.observe(ui.score)
requestAnimationFrame(redraw)
`;export{e as default};
