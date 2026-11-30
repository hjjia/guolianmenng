/** A saved state completely determines gameplay randomness. Presentation uses another source. */
export class SeededRandom {
    private state: number;

    constructor(seed: number) {
        this.state = seed >>> 0;
    }

    getState(): number {
        return this.state;
    }

    next(): number {
        this.state = (this.state + 0x6D2B79F5) >>> 0;
        let value = this.state;
        value = Math.imul(value ^ value >>> 15, value | 1);
        value ^= value + Math.imul(value ^ value >>> 7, value | 61);
        return ((value ^ value >>> 14) >>> 0) / 4294967296;
    }

    index(length: number): number {
        if (!Number.isInteger(length) || length <= 0) {
            throw new Error('Random selection requires a non-empty collection.');
        }
        return Math.floor(this.next() * length);
    }

    shuffle<T>(values: T[]): void {
        for (let index = values.length - 1; index > 0; index--) {
            const other = this.index(index + 1);
            [values[index], values[other]] = [values[other], values[index]];
        }
    }
}
