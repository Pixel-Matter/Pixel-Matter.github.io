const t=`/** The time in seconds at which a cycle of \`entry\` starts, and the cycle at a time. An entry plays at its tempo,
    \`cps\`, from the cycle \`cycle\`, which starts at the second \`time\`. */
export const cycleTime = (entry, cycle) => entry.time + (cycle - entry.cycle) / entry.cps
export const cycleAt = (entry, time) => entry.cycle + (time - entry.time) * entry.cps

/** Plays one pattern after another, each at its own tempo. An entry is \`{ pattern, cps }\`: the scheduler gives it a
    \`cycle\` and a \`time\`. Every \`interval\` seconds it queries the patterns up to \`lookahead\` seconds after
    \`getTime()\`, with \`query(entry, beginCycle, endCycle)\`, which throws for a pattern that fails. It passes each
    note that starts to \`onNote\`, with the time the next entry cuts it at. */
export class Scheduler {
    constructor({ getTime, query, onSwitch, onNote, onError, interval = 0.05, lookahead = 0.6, margin = 0.05 }) {
        Object.assign(this, { getTime, query, onSwitch, onNote, onError, interval, lookahead, margin })
    }

    /** Plays \`entry\` from cycle 0, \`margin\` seconds from now. */
    start(entry) {
        this.stop()
        this.queried = 0
        this.active = Object.assign(entry, { cycle: 0, time: this.getTime() + this.margin })
        this.onSwitch(entry)
        this.tick()
        this.timer = setInterval(() => this.tick(), this.interval * 1000)
    }

    stop() {
        clearInterval(this.timer)
        this.active = this.pending = this.timer = undefined
    }

    /** Switches to \`entry\`, and to its tempo, on the first cycle that starts \`margin\` seconds from now or later, and
        after the cycle the playing entry started on. Returns that cycle. A pattern that fails to play its first cycle
        throws here, and the playing one goes on. */
    replace(entry) {
        const { active } = this
        const cycle = Math.max(active.cycle + 1, Math.ceil(cycleAt(active, this.getTime() + this.margin)))
        this.query(entry, cycle, cycle + 1)
        this.pending = Object.assign(entry, { cycle })
        this.queried = Math.min(this.queried, cycle) // the switch replaces the notes already passed on after it
        this.tick()
        return cycle
    }

    tick() {
        try {
            const now = this.getTime()
            // After a stall, skip the notes that would sound late.
            this.queried = Math.max(this.queried, Math.min(cycleAt(this.active, now), this.pending?.cycle ?? Infinity))
            for (;;) {
                const { active, pending } = this
                const switchTime = pending ? cycleTime(active, pending.cycle) : Infinity
                const switching = switchTime <= now + this.lookahead
                const begin = this.queried
                const end = switching ? pending.cycle : cycleAt(active, now + this.lookahead)
                if (end > begin) {
                    this.queried = end // first, so that a pattern that throws skips the span
                    for (const hap of this.query(active, begin, end)) {
                        if (hap.hasOnset()) {
                            this.onNote(hap, active, cycleTime(active, hap.whole.begin), hap.duration / active.cps,
                                switchTime)
                        }
                    }
                }
                if (!switching) return
                this.active = Object.assign(pending, { time: switchTime })
                this.pending = undefined
                this.onSwitch(pending)
            }
        } catch (error) {
            this.onError(error)
        }
    }
}
`;export{t as default};
