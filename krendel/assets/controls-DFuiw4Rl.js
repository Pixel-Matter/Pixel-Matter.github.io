const e=`import { Pattern, freq, registerControl } from '@strudel/core'

// The chip's switches have Studio's names for them, as uZX's tools/krendel/uzx.mjs does. \`envelope\` and \`envshape\` are
// longer because Strudel has its own \`env\` and \`shape\`, which mean something else.
// The rest of a note's sound uses Strudel's controls: noise, attack, decay, sustain, release, penv, pattack,
// pdecay, vib, vibmod, tremolo, tremolodepth and pan. sound.js reads them all.
// Each name's comment is its doc in the Reference tab.
const names = [
    /** 1 or 0, a tracker's T: the square wave. A list is a table, a value each frame, whose last value holds.
        @tags chip
        @synonyms T
        @example note("c6").tone(0).noise(1) */
    'tone',
    /** 1 or 0, a tracker's E: the level follows the chip's envelope. A list is a table, a value each frame, whose
        last value holds.
        @tags chip, envelope
        @synonyms E
        @example note("c3").envelope(1).envshape("saw") */
    'envelope',
    /** 1: the note's pitch is the envelope's. With \`tone(0)\` and \`envelope(0)\` the note only sets that pitch and
        takes no channel.
        @tags chip, envelope
        @example note("b1").T(0).E(1).envdrive(1).envshape("tri") */
    'envdrive',
    /** 1: the note restarts the envelope it drives. A list is a table of the frames that restart it, whose last
        value holds: a table that ends at 1 restarts the envelope in every frame from there.
        @tags chip, envelope */
    'envretrig',
    /** The envelope shape: \`tri\`, \`trifall\`, \`saw\`, \`sawfall\`, \`attack\`, \`decay\`, \`attackcut\`, \`decayhold\`, or 0–7.
        A list is a table, a shape each frame, whose last holds: each change restarts the envelope.
        @tags chip, envelope
        @example note("c3").E(1).envshape("<tri saw>") */
    'envshape',
    /** 1: the note's pitch moves to the nearest at which the chip's envelope has a whole period, so that a tone and
        the envelope at that pitch match exactly and their sum doesn't beat. Set it on the tone's note and on the
        note that drives the envelope, with the same \`envshape\` on both: a sawtooth's steps are half as far apart
        as a triangle's, which a note without a shape snaps to, so two shapes snap some notes to two pitches. It moves the note's own pitch: \`orn\`, \`penv\` and \`vib\` move from there
        unsnapped.
        @tags chip, envelope, pitch
        @example note("b1 d2").E(1).envdrive(1).envshape("saw").envsnap(1) */
    'envsnap',
    /** The noise's pitch: 0 highest … 31 lowest. A list is a table, a value each frame, whose last value holds:
        \`noiseperiod("2:6:12")\` is a falling noise.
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
    /** The chip's volume, 0–15, instead of attack, decay and sustain. A list is a table, a value each frame, whose
        last value holds: at most 64 steps, and a table that ends at 0 ends the note. \`gain\` moves it to the volume whose
        signal is nearest.
        @tags chip, table
        @synonyms vols
        @example note("c2").vol("15:12:8:0") */
    'vol',
    /** The pitch as the chip's period, instead of a note: the tone's, 1–4095, at the chip's clock. For a note that
        only drives the envelope, with \`tone(0)\` and \`envdrive(1)\`, it is the envelope's period, 1–65534. With \`tone(1)\` and
        \`envdrive(1)\` it is the tone's, and the envelope's period comes from the tone's pitch. A list is a table, a
        value each frame, whose last value holds: at most 64 steps. \`orn\`, \`penv\`, \`vib\` and \`detune\` move the pitch
        from there, so the chip's period is this one only without them.
        @tags chip, table, pitch
        @synonyms periods
        @example period("512 768")
        @example period("512:768:1024:1152").vol("15:12:8:0") */
    'period',
]

// The names the tables had before, which the code of a shared link may have.
const formerNames = { vol: ['vols'], period: ['periods'] }

/** Functions for the evaluation scope. Registering also adds each as a Pattern method. */
export const controls = Object.assign({}, ...names.map(name => registerControl(name, ...(formerNames[name] ?? []))))

/** The pitch in Hz, instead of a note. Krendel takes Strudel's control for it, and a list as a table, a value each
    frame, whose last value holds: at most 64 steps.
    @name freq
    @tags table, pitch
    @synonyms freqs
    @example freq("220:110:55") */
controls.freqs = freq
Pattern.prototype.freqs = Pattern.prototype.freq

/** Moves the note's pitch by semitones, which may be a fraction. Krendel takes Strudel's control for it, which
    there is for its own synths. It comes after \`envsnap\`, wherever it is in the code, so with both the note is that
    far from the envelope's whole period, and beats. A list is a table, a value each frame, whose last value holds. The chip's periods are whole numbers, so a high tone or a low
    envelope moves in coarse steps.
    @name detune
    @tags pitch
    @example note("b1 d2").detune(0.1)
    @example note("c2").E(1).envdrive(1).envshape("saw").envsnap(1).detune("<0 .2>") */
/** The volume as a share of the signal, 1 unless set. Krendel takes Strudel's control for it: the chip plays the
    volume whose signal is nearest. A list is a table, a value each frame, whose last value holds.
    @name gain
    @tags chip, table
    @example note("c3").gain("1:.5:.25") */
/** 1 or 0, a tracker's N: the chip's noise, at \`noiseperiod\`. Krendel takes Strudel's control for it, and a list
    as a table, a value each frame, whose last value holds: \`noise("1:1:0")\` is two frames of noise.
    @name noise
    @tags chip, noise
    @synonyms N
    @example note("c6").T(0).N(1).noiseperiod(1) */
// A tracker's mask letters, as methods only: \`.T(0).N(1)\`. Lower case would take Strudel's \`n\`, the note number.
for (const [letter, name] of [['T', 'tone'], ['N', 'noise'], ['E', 'envelope']]) {
    Pattern.prototype[letter] = Pattern.prototype[name]
}
`;export{e as default};
