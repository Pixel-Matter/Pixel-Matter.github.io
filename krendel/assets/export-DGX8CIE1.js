const e=`import { AllocationRule } from './rule.js'

// A pattern as a file: the engine renders its notes here on the page, faster than they sound, and the result is
// encoded as a WAV or a PSG. Pure functions.

const sample16 = value => Math.round(Math.max(-1, Math.min(1, value)) * 32767)

/** Renders \`frames\` samples of the chip playing \`commands\`: the worklet's gate commands, in the order of their
    \`frame\`, which counts samples from the start. Returns the sound as 16-bit stereo samples, left then right, and
    the chip's register writes as the body of a PSG file. \`wasmModule\` is the compiled engine. \`allocate\` is the
    source of the code's allocate() rule, if it has one, and \`instruments\` the names by instrument tag: a rule
    that fails stops the export. */
export function renderChip(wasmModule, { sampleRate, isYm, chipClock, fps, commands, frames, allocate, instruments }) {
    const engine = new WebAssembly.Instance(wasmModule, {}).exports
    // public/engine.wasm is built separately, so it can be older than this file.
    const missing = ['uzx_psg_data', 'uzx_set_owners'].filter(name => typeof engine[name] !== 'function')
    if (missing.length) {
        throw new Error(\`engine.wasm is out of date: it has no \${missing.join(', ')}. Rebuild the WASM engine.\`)
    }
    engine._initialize?.()
    if (!engine.uzx_init(sampleRate, isYm ? 1 : 0, fps, chipClock)) {
        throw new Error('The engine takes a sample rate from 8000 to 384000 Hz')
    }
    const rule = new AllocationRule(engine, message => { throw new Error(message) })
    rule.set(allocate, instruments)
    const floats = new Float32Array(engine.memory.buffer)
    const bytes = new Uint8Array(engine.memory.buffer)
    const left = engine.uzx_audio_left() >>> 2
    const right = engine.uzx_audio_right() >>> 2
    const pcm = new Int16Array(frames * 2)
    const psg = []
    let next = 0
    for (let frame = 0; frame < frames;) {
        for (; next < commands.length && commands[next].frame <= frame; next++) {
            const { gate, sound, occurrence, instrument, pitch, velocity } = commands[next]
            if (!gate) {
                engine.uzx_note_off(occurrence)
                continue
            }
            if (sound.length !== engine.uzx_sound_length()) {
                throw new Error('engine.wasm is out of date: its note record has another size. Rebuild the WASM engine.')
            }
            floats.set(sound, engine.uzx_note_sound() >>> 2)
            engine.uzx_note_on(occurrence, instrument, pitch, velocity)
        }
        const until = next < commands.length ? commands[next].frame : frames
        // The engine renders 128 samples at most, and a rule is asked before each frame.
        const count = rule.prepare(Math.min(128, until - frame, frames - frame), sampleRate / fps)
        engine.uzx_render(count)
        for (let i = 0; i < count; i++) {
            pcm[(frame + i) * 2] = sample16(floats[left + i])
            pcm[(frame + i) * 2 + 1] = sample16(floats[right + i])
        }
        const log = engine.uzx_psg_data() >>> 0
        psg.push(...bytes.subarray(log, log + engine.uzx_psg_count()))
        engine.uzx_psg_clear()
        frame += count
    }
    return { pcm, psg }
}

/** A WAV file of 16-bit stereo samples, left then right. */
export function encodeWav(pcm, sampleRate) {
    const data = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength) // little-endian, as every browser's CPU is
    const file = new Uint8Array(44 + data.length)
    const header = new DataView(file.buffer)
    const text = (offset, word) => file.set([...word].map(letter => letter.charCodeAt(0)), offset)
    text(0, 'RIFF')
    header.setUint32(4, 36 + data.length, true)
    text(8, 'WAVEfmt ')
    header.setUint32(16, 16, true) // the format's size
    header.setUint16(20, 1, true) // PCM
    header.setUint16(22, 2, true) // channels
    header.setUint32(24, sampleRate, true)
    header.setUint32(28, sampleRate * 4, true) // bytes a second
    header.setUint16(32, 4, true) // bytes in a sample of both channels
    header.setUint16(34, 16, true) // bits
    text(36, 'data')
    header.setUint32(40, data.length, true)
    file.set(data, 44)
    return file
}

/** A PSG file of the register writes that renderChip() returns: a 16-byte header, the frames, and the end's mark.
    The format has no frame rate: its players play 50 frames a second. */
export function encodePsg(body) {
    // ponytail: every frame has its own 0xFF; pack the frames that write nothing as 0xFE counts if files grow large.
    return Uint8Array.from([0x50, 0x53, 0x47, 0x1a, ...new Array(12).fill(0), ...body, 0xfd])
}
`;export{e as default};
