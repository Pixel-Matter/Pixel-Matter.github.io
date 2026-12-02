const e=`// A pattern's own rule for who has the chip's channels, \`allocate()\` in its code, run against the engine. The
// worklet runs it while the pattern plays, and export.js while it renders a file.

const MAX_VOICES = 16;
const VOICE_WORDS = 8;
const OWNER_AUTO = 0xffffffff;
const TONE = 1, NOISE = 2, ENVELOPE = 4, ENVDRIVE = 8, RELEASED = 16;

/** What a rule returned for a channel or a generator, as a voice's ID: a voice, its ID, or nothing. */
const ownerId = owner => owner == null ? 0 : (typeof owner === "object" ? owner.id : owner) >>> 0;

/** What the code that makes a rule's function has before the rule's source. */
export const RULE_PREFIX = '"use strict"; return (';

export class AllocationRule {
    /** \`engine\` is the WASM instance's exports. \`report(message, stack)\` hears what goes wrong, once for each rule
        set: a rule that fails every frame would flood it. \`stack\` is that of an error the rule threw. */
    constructor(engine, report) {
        this.engine = engine;
        this.report = report;
        this.heapFloat = new Float32Array(engine.memory.buffer);
        this.heapUint = new Uint32Array(engine.memory.buffer);
        this.allocate = null;
        this.instrumentNames = [];
        // The rule is called with the same objects every frame, which leaves little for the garbage collector.
        this.voicePool = Array.from({length: MAX_VOICES}, () => ({}));
        this.voices = [];
        this.held = {a: 0, b: 0, c: 0};
        this.reported = false;
    }

    /** Sets the rule from the source of a function, or no rule without one: then the engine allocates.
        \`instrumentNames\` has the names by a voice's instrument tag. */
    set(source, instrumentNames) {
        this.allocate = null;
        this.instrumentNames = Array.isArray(instrumentNames) ? instrumentNames : [];
        this.held = {a: 0, b: 0, c: 0};
        this.reported = false;
        if (typeof source !== "string")
            return;
        try {
            const rule = new Function(\`\${RULE_PREFIX}\${source})\`)();
            if (typeof rule !== "function")
                throw new Error("it is not a function");
            this.allocate = rule;
        } catch (error) {
            this.fail(\`allocate() can't use this function: \${error?.message ?? error}\`);
        }
    }

    /** Call before each render of \`count\` samples. Asks the rule about the frame that starts with the next
        sample, if one does, and returns how many samples to render, so that the next call is before the next
        frame. \`frameSamples\` is the length of the shortest frame. */
    prepare(count, frameSamples) {
        if (!this.allocate)
            return count;
        const untilFrame = this.engine.uzx_samples_until_frame();
        if (untilFrame === 0)
            this.run();
        return Math.min(count, untilFrame || Math.max(1, Math.floor(frameSamples)));
    }

    fail(message, stack) {
        const first = !this.reported;
        this.reported = true;
        if (first)
            this.report(message, stack);
    }

    /** A rule that throws is dropped, and a frame whose owners the engine refuses is allocated by the engine. */
    run() {
        const base = (this.engine.uzx_frame_voices() >>> 0) >>> 2;
        const count = Math.min(this.heapUint[base], MAX_VOICES);
        this.voices.length = count;
        for (let i = 0; i < count; i++) {
            const word = base + 1 + i * VOICE_WORDS;
            const tag = this.heapUint[word + 1];
            const flags = this.heapUint[word + 7];
            const pan = this.heapFloat[word + 6];
            const voice = this.voicePool[i];
            voice.id = this.heapUint[word];
            voice.s = tag ? this.instrumentNames[tag] : undefined; // tag 0 is a note without an instrument
            voice.pitch = this.heapFloat[word + 2];
            voice.level = this.heapFloat[word + 3];
            voice.age = this.heapUint[word + 4];
            voice.prio = this.heapUint[word + 5];
            voice.pan = pan < 0 ? undefined : pan;
            voice.tone = (flags & TONE) !== 0;
            voice.noise = (flags & NOISE) !== 0;
            voice.envelope = (flags & ENVELOPE) !== 0;
            voice.envdrive = (flags & ENVDRIVE) !== 0;
            voice.released = (flags & RELEASED) !== 0;
            this.voices[i] = voice;
        }
        let owners;
        try {
            owners = this.allocate(this.voices, this.held) ?? {};
        } catch (error) {
            this.allocate = null;
            this.fail(\`allocate()'s function failed, so the chip allocates as usual: \${error?.message ?? error}\`,
                error?.stack);
            return;
        }
        const a = ownerId(owners.a), b = ownerId(owners.b), c = ownerId(owners.c);
        const noise = owners.noise === undefined ? OWNER_AUTO : ownerId(owners.noise);
        const envelope = owners.envelope === undefined ? OWNER_AUTO : ownerId(owners.envelope);
        if (this.engine.uzx_set_owners(a, b, c, noise, envelope)) {
            this.held.a = a;
            this.held.b = b;
            this.held.c = c;
        } else {
            this.fail("allocate()'s function returned a voice that is not sounding, or one voice for two "
                + "channels. The chip allocates such a frame as usual.");
        }
    }
}
`;export{e as default};
