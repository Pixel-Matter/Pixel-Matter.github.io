const e=`import { Interval, Scale } from '@tonaljs/tonal'

/** The engine's NoteSound record (engine/Engine.h): 30 floats, then the ornament's offsets, the level and tone
    tables, and the tables of the controls in \`controlTables\`, each after its count of steps. The worklet checks the
    length against the engine's. */
export const soundLength = 174 + 8 * 65
const maxOrnamentSteps = 16
const maxTableSteps = 64
const ornamentAt = 30
const levelsAt = ornamentAt + maxOrnamentSteps
const tonesAt = levelsAt + maxTableSteps
const controlTablesAt = tonesAt + maxTableSteps

/** Envelope shapes in the engine's order, as \`envshape\` names them. */
export const shapes = ['tri', 'trifall', 'saw', 'sawfall', 'attack', 'decay', 'attackcut', 'decayhold']

const toSwitch = x => (x === true || Number(x) >= 0.5 ? 1 : 0)
const number = (x, fallback) => (x === undefined ? fallback : Number(x))

/** A control's one value: the first of a list, which is its table. */
const single = value => (Array.isArray(value) ? value[0] : value)
/** Whether a switch is on in any frame of the note. */
const everOn = (value, fallback) => [value ?? fallback].flat().some(toSwitch)

/** The controls that take a list as a table, a value for each frame, in the order of the engine's tables, with what
    turns a step into the engine's value. */
const controlTables = [
    ['tone', toSwitch], ['noise', toSwitch], ['envelope', toSwitch], ['noiseperiod', Number], ['gain', Number],
    ['detune', Number], ['envshape', toShape], ['envretrig', toSwitch],
]

/** The numbers of a list control, as \`orn("0:2:4")\` gives them. */
function steps(name, value, most) {
    const list = value === undefined ? [] : [value].flat().map(Number)
    if (list.length > most) throw new Error(\`\${name}: at most \${most} steps\`)
    return list
}

function toShape(x) {
    const index = typeof x === 'string' && Number.isNaN(Number(x)) ? shapes.indexOf(x) : Number(x)
    if (!Number.isInteger(index) || index < 0 || index >= shapes.length) {
        throw new Error(\`envshape: "\${x}" is not one of \${shapes.join(', ')} or 0–7\`)
    }
    return index
}

/** The ornament's offsets in semitones from \`pitch\`.
    With a scale (\`.scale()\` names it as "B3 minor") and a pitch on one of its steps, the offsets are scale steps.
    Otherwise they are semitones already.
*/
export function ornamentSemitones(offsets, pitch, scale) {
    const steps = scale ? Scale.get(scale) : undefined
    if (!steps || steps.empty || !steps.tonic) return offsets
    const semitones = steps.intervals.map(interval => Interval.semitones(interval))
    const tonic = Interval.semitones(Interval.distance('C', steps.tonic.replace(/-?\\d+$/, '')))
    const from = semitones.indexOf((((pitch - tonic) % 12) + 12) % 12)
    if (from < 0) return offsets
    return offsets.map(offset => {
        const step = from + Math.round(offset)
        const octave = Math.floor(step / semitones.length)
        return semitones[step - octave * semitones.length] + 12 * octave - semitones[from]
    })
}

/** The pitch envelope as Strudel's \`penv\` reads: with a decay the pitch goes out to \`penv\` and comes back,
    with an attack alone it arrives from \`penv\` below. */
function pitchEnvelope({ penv, pattack, pdecay }) {
    if (!Number(penv)) return [0, 0, 0, 0]
    return pdecay === undefined
        ? [-Number(penv), 0, number(pattack, 0.2), 0]
        : [0, Number(penv), number(pattack, 0), Number(pdecay)]
}

/** The pitch a note plays at: its own, or with \`envsnap\` the nearest at which the chip's envelope has a whole
    period at \`clock\` Hz, and then \`detune\` semitones from there. A snapped tone's period is 16 of a sawtooth's or 32
    of a triangle's exactly, so the tone and the envelope keep one phase; a detune after it is how far off they go. */
export function playedPitch(v, pitch, clock) {
    // A list of detunes is a table, which the engine adds frame by frame.
    return snappedPitch(v, pitch, clock) + (Array.isArray(v.detune) ? 0 : number(v.detune, 0))
}

function snappedPitch(v, pitch, clock) {
    if (!toSwitch(v.envsnap)) return pitch
    // Without a shape the note snaps as for a triangle, which is a whole period of a sawtooth too.
    const cycle = clock / envelopeDivisor(v)
    const period = Math.max(1, Math.round(cycle / (440 * 2 ** ((pitch - 69) / 12))))
    return pitchOfHz(cycle / period)
}

const pitchOfHz = hz => 69 + 12 * Math.log2(hz / 440)

/** The chip's clock ticks in one of the envelope's periods, by the pitch that sounds: a triangle takes two of the
    envelope's periods to repeat. */
const envelopeDivisor = v => (toShape(single(v.envshape) ?? 0) < 2 ? 512 : 256)

/** The pitches that \`period\` or \`freq\` give a note, one for each frame, or none without them. A period is the
    tone's, as the chip counts it at \`clock\` Hz, or the envelope's for a note that only drives the envelope, with
    \`tone(0)\` and \`envdrive(1)\`. */
export function tonePitches(v, clock) {
    if (v.period !== undefined && v.freq !== undefined) {
        throw new Error('period and freq both set the pitch: use one of them')
    }
    if (v.period === undefined) return steps('freq', v.freq, maxTableSteps).map(pitchOfHz)
    const ofEnvelope = !everOn(v.tone, 1) && toSwitch(v.envdrive)
    const cycle = clock / (ofEnvelope ? envelopeDivisor(v) : 16)
    return steps('period', v.period, maxTableSteps).map(period => pitchOfHz(cycle / period))
}

/** The pitches the engine takes, its UZX_LOWEST_PITCH and UZX_HIGHEST_PITCH: all that the chip's registers sound. */
export const lowestPitch = -100
export const highestPitch = 170

/** Throws for a pitch whose period the chip's register can't hold, at \`clock\` Hz: the tone's of a note with its
    tone on, and the envelope's of a note that drives the envelope. \`pitches\` are the note's own and its table's. */
export function checkPeriods(v, pitches, clock) {
    const check = (name, most, divisor) => {
        for (const pitch of pitches) {
            const period = Math.round(clock / divisor / (440 * 2 ** ((pitch - 69) / 12)))
            if (!(period >= 1 && period <= most)) {
                throw new Error(\`The \${name}'s period is 1–\${most}, and this pitch needs \${period}: \`
                    + \`it is too \${period < 1 ? 'high' : 'low'} for the chip\`)
            }
        }
    }
    if (everOn(v.tone, 1)) check('tone', 4095, 16)
    if (toSwitch(v.envdrive)) check('envelope', 65534, envelopeDivisor(v))
}

/** The names by instrument tag, as the piano roll's legend shows them: a note without \`s\`, then the instruments
    that a pattern's code defined. */
export const instrumentNames = instruments => ['note', ...Object.keys(instruments)]

/** A Strudel event's controls over those of the instrument its \`s\` names, with the instrument's tag.
    \`instruments\` has the controls of each instrument that the pattern's code defined. */
export function withInstrument(value, instruments = {}) {
    if (value.s === undefined) return { instrument: 0, controls: value }
    const tag = instrumentNames(instruments).indexOf(value.s, 1)
    if (tag < 0) {
        throw new Error(\`No instrument "\${value.s}". Define it: instrument("\${value.s}", note("c2").decay(.1))\`)
    }
    return { instrument: tag, controls: { ...instruments[value.s], ...value } }
}

/** The engine's record for a note with the controls \`v\`. \`pitch\` is its MIDI pitch, \`scale\` the event's scale if
    it has one, \`fps\` the frame rate: the controls' times are in seconds and the record's in frames. \`clock\` is the
    chip's, in Hz, which a \`period\` counts. */
export function noteSound(v, { pitch, scale, fps, clock }) {
    const frames = (seconds, fallback = 0) => number(seconds, fallback) * fps
    const ornament = ornamentSemitones(steps('orn', v.orn, maxOrnamentSteps), pitch, scale)
    const [pitchStart, pitchPeak, pitchAttack, pitchDecay] = pitchEnvelope(v)
    // A table has a value for each frame. The chip has 16 volumes; the tone is its period, or a frequency in Hz.
    const levels = steps('vol', v.vol, maxTableSteps).map(volume => volume / 15)
    // One pitch is the note's own, which the page gives as \`pitch\`: a table is for more.
    // One detune moves them all, as it moves the note's own; a list of detunes the engine adds.
    const detune = Array.isArray(v.detune) ? 0 : number(v.detune, 0)
    const tones = tonePitches(v, clock).map(tone => tone + detune)
    if (tones.length < 2) tones.length = 0

    const sound = new Float32Array(soundLength)
    sound.set([
        toSwitch(single(v.tone) ?? 1),
        toSwitch(single(v.noise)),
        toSwitch(single(v.envelope)),
        toSwitch(v.envdrive),
        toSwitch(single(v.envretrig)),
        v.envshape === undefined ? 0 : toShape(single(v.envshape)),
        number(single(v.noiseperiod), 0),
        frames(v.noisehold),
        number(v.prio, 0),
        number(v.pan, -1),
        frames(v.attack),
        frames(v.decay),
        // As in Strudel, a decay without a sustain level falls to silence.
        number(v.sustain, v.decay === undefined ? 1 : 0),
        frames(v.release),
        pitchStart,
        pitchPeak,
        frames(pitchAttack),
        frames(pitchDecay),
        number(v.vib, 0) / fps,
        number(v.vibmod, 0.5),
        frames(v.vibdelay),
        number(v.noisevib, 0) / fps,
        number(v.noisevibmod, 12), // an octave each way
        frames(v.noisevibdelay),
        number(v.tremolo, 0) / fps,
        number(v.tremolodepth, 1), // down to silence, as in Strudel
        frames(v.ornstep), // without it each step lasts one frame
        ornament.length,
        levels.length,
        tones.length,
    ])
    sound.set(ornament, ornamentAt)
    sound.set(levels, levelsAt)
    sound.set(tones, tonesAt)
    controlTables.forEach(([name, convert], index) => {
        if (!Array.isArray(v[name])) return
        // A shape has a name, so each step goes as it is to what converts it.
        if (v[name].length > maxTableSteps) throw new Error(\`\${name}: at most \${maxTableSteps} steps\`)
        const table = v[name].map(convert)
        sound.set([table.length, ...table], controlTablesAt + index * (1 + maxTableSteps))
    })
    if (!sound.every(Number.isFinite)) {
        throw new Error('A sound control of this note is not a number')
    }
    return sound
}
`;export{e as default};
