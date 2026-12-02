const e=`import { Pattern, note, register, registerControl } from '@strudel/core'

// The chip's switches have Studio's names for them, as uZX's tools/krendel/uzx.mjs does. \`envelope\` and \`envshape\` are
// longer because Strudel has its own \`env\` and \`shape\`, which mean something else.
// The rest of a note's sound uses Strudel's controls: noise, attack, decay, sustain, release, penv, pattack,
// pdecay, vib, vibmod, tremolo, tremolodepth and pan. sound.js reads them all.
// Each name's comment is its doc in the Reference tab.
const names = [
    /** 1 or 0, a tracker's T: the square wave.
        @tags chip
        @synonyms T
        @example note("c6").tone(0).noise(1) */
    'tone',
    /** 1 or 0, a tracker's E: the level follows the chip's envelope.
        @tags chip, envelope
        @synonyms E
        @example note("c3").envelope(1).envshape("saw") */
    'envelope',
    /** 1: the note's pitch is the envelope's. With \`tone(0)\` and \`envelope(0)\` the note only sets that pitch and
        takes no channel.
        @tags chip, envelope
        @example note("b1").T(0).E(1).envdrive(1).envshape("tri") */
    'envdrive',
    /** 1: the note restarts the envelope it drives.
        @tags chip, envelope */
    'envretrig',
    /** The envelope shape: \`tri\`, \`trifall\`, \`saw\`, \`sawfall\`, \`attack\`, \`decay\`, \`attackcut\`, \`decayhold\`, or 0–7.
        @tags chip, envelope
        @example note("c3").E(1).envshape("<tri saw>") */
    'envshape',
    /** The noise's pitch: 0 highest … 31 lowest.
        @tags chip, noise
        @example note("c6").T(0).N(1).noiseperiod("<1 8>") */
    'noiseperiod',
    /** Seconds of noise from the note's start.
        @tags chip, noise
        @example note("c4").N(1).noisehold(2 / fps) */
    'noisehold',
    /** A vibrato of the noise's pitch: its rate in Hz.
        @tags chip, noise */
    'noisevib',
    /** The noise vibrato's depth in semitones each way from \`noiseperiod\`, 12 unless set, which halves and doubles
        the period.
        @tags chip, noise */
    'noisevibmod',
    /** Seconds before the noise vibrato starts.
        @tags chip, noise */
    'noisevibdelay',
    /** Who plays when the chip has too few channels: the higher, then the later. 0 to 127; 0 unless set.
        @tags channels
        @example s("kick hat").prio(2) */
    'prio',
    /** Seconds before the vibrato starts.
        @tags pitch
        @example note("c4").vib(6).vibmod(.3).vibdelay(.2) */
    'vibdelay',
    /** Pitch offsets that loop inside one note, at most 16. After \`.scale()\` they are scale steps, else semitones.
        @tags pitch, ornament
        @example n("0 2").scale("B3:minor").orn("0:2:4") */
    'orn',
    /** Seconds per ornament step, one frame unless set.
        @tags pitch, ornament
        @example note("c4").orn("0:4:7").ornstep(3 / fps) */
    'ornstep',
    /** A table of the chip's volume, 0–15, a value each frame, instead of attack, decay and sustain. At most 64
        steps; a table that ends at 0 ends the note.
        @tags table
        @example note("c2").vols("15:12:8:0") */
    'vols',
    /** A table of the tone's period, 9–4095, a value each frame, instead of the note's pitch. At most 64 steps.
        @tags table, pitch
        @example note("c2").periods("512:768:1024:1152") */
    'periods',
    /** A table of the tone's frequency in Hz, a value each frame, instead of the note's pitch. At most 64 steps.
        @tags table, pitch
        @example note("c2").freqs("220:110:55") */
    'freqs',
]

/** Functions for the evaluation scope. Registering also adds each as a Pattern method. */
export const controls = Object.assign({}, ...names.map(name => registerControl(name)))

/** Moves the note's pitch by semitones, which may be a fraction: \`.detune(x)\` is \`.add(note(x))\`. It replaces
    Strudel's \`detune\`, which is for its own synths. The chip's periods are whole numbers, so a high tone or a low
    envelope moves in coarse steps.
    @tags pitch
    @param {number | Pattern} semitones how far up, or down if negative
    @example note("b1 d2").detune(0.1) */
export const detune = register('detune', (semitones, pattern) => pattern.add(note(semitones)))

/** 1 or 0, a tracker's N: the chip's noise, at \`noiseperiod\`. Krendel takes Strudel's control for it.
    @name noise
    @tags chip, noise
    @synonyms N
    @example note("c6").T(0).N(1).noiseperiod(1) */
// A tracker's mask letters, as methods only: \`.T(0).N(1)\`. Lower case would take Strudel's \`n\`, the note number.
for (const [letter, name] of [['T', 'tone'], ['N', 'noise'], ['E', 'envelope']]) {
    Pattern.prototype[letter] = Pattern.prototype[name]
}
`;export{e as default};
