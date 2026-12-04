import { Animation, AnimationClip, AudioClip, AudioSource, Color, Font, instantiate, isValid, Label, Node,
    ParticleSystem, Prefab, Tween, tween, UITransform, Vec3 } from 'cc';
import { SpecialEffect } from '../../gameplay/model/BoardState';

interface SelectedPiece { id: string; point: Vec3; node: Node; }
export interface ClearPiece { point: Vec3; node: Node; score?: number; destination?: Vec3; }
export type FeedbackSound = 'select' | 'clear' | 'bridge' | 'harvest' | 'step';
export type SpecialSound = 'star' | 'line' | 'cross' | 'burst';
export interface AuthoredSpecialFeedback {
    star: Prefab; preview: AnimationClip; fly: AnimationClip; arrive: AnimationClip; idle: AnimationClip;
    lineMarker: Prefab; crossMarker: Prefab; burstMarker: Prefab; line: Prefab; burst: Prefab; hand: Prefab; bonusFont: Font;
}
export interface AuthoredFeedback {
    rating: Prefab;
    connection: Prefab; clear: Prefab; collection: Prefab; score: Prefab;
    selected: AnimationClip; hide: AnimationClip; landing: AnimationClip;
    special?: AuthoredSpecialFeedback;
    victory?: { intro: AnimationClip; celebration: Prefab; launch: AnimationClip };
}

/** Reuses the original authored clips/prefabs. No presentation randomness enters game rules. */
export class BoardFeedback {
    readonly stats = { selections: 0, clears: 0, bursts: 0, flights: 0, bridges: 0, sounds: 0,
        specialFlights: 0, specialTriggers: 0, specialPreviews: 0, scoreFlights: 0,
        harvestIntros: 0, harvestSteps: 0, harvestWaves: 0 };
    private readonly selection = new Map<string, { piece: Node; hint: boolean }>();
    private readonly connections = new Map<string, Node>();
    private readonly transient = new Set<Node>();
    private readonly jobs = new Set<{ stop: () => void }>();
    private readonly pending = new Set<Promise<void>>();
    private readonly playing = new Map<Node, () => void>();
    private disposed = false;
    private readonly previewMarkers = new Map<Node, Node>();
    private readonly specialPieces = new WeakSet<Node>();
    private soundEnabled = true;
    private themeColor:Color|null=null;
    setTheme(hex:string):void{const value=parseInt(hex.replace('#',''),16);this.themeColor=new Color(value>>16&255,value>>8&255,value&255,255);}
    private assets: AuthoredFeedback | null = null;
    private clips: Partial<Record<FeedbackSound | SpecialSound, AudioClip>> = {};

    constructor(private readonly connectionLayer: Node, private readonly boardEffects: Node,
        private readonly screenEffects: Node, private readonly audio: AudioSource,
        private readonly collectionTarget: () => Vec3 = () => new Vec3(40, -424, 0)) {}

    get activeTransient(): number { return this.transient.size; }
    get selectedCount(): number { return this.selection.size; }
    get connectionCount(): number { return this.connections.size; }
    get connectionParticles(): number {
        let count = 0;
        for (const node of this.connections.values()) for (const emitter of node.getComponentsInChildren(ParticleSystem)) {
            count += emitter.getParticleCount();
        }
        return count;
    }

    configure(assets: AuthoredFeedback, clips: Partial<Record<FeedbackSound | SpecialSound, AudioClip>>): void {
        this.assets = assets; this.clips = clips;
    }

    preparePiece(node: Node): void {
        if (!this.assets) return;
        const animation = node.addComponent(Animation);
        animation.clips = [this.assets.selected, this.assets.hide, this.assets.landing,
            ...(this.assets.special ? [this.assets.special.idle] : [])];
    }

    setSound(enabled: boolean): void { this.soundEnabled = enabled; if (!enabled) this.audio.stop(); }

    playRatingSound(clip: AudioClip): void {
        if (this.soundEnabled && !this.disposed) this.audio.playOneShot(clip, .82);
    }
    sound(name: FeedbackSound | SpecialSound): void {
        const clip = this.clips[name];
        if (!this.soundEnabled || !clip || this.disposed) return;
        this.audio.playOneShot(clip, name === 'select' ? 0.38 : 0.55);
        this.stats.sounds++;
    }

    private spawn(prefab: Prefab, parent: Node, point: Vec3, transient = true): Node {
        const node = instantiate(prefab);
        const layer = (child: Node): void => { child.layer = parent.layer; child.children.forEach(layer); };
        layer(node); parent.addChild(node); node.setPosition(point);
        if (transient) this.transient.add(node);
        for (const emitter of node.getComponentsInChildren(ParticleSystem)) {
            if(this.themeColor){const tint=this.themeColor.clone();tint.a=emitter.startColor.color.a;emitter.startColor.color=tint;}
            emitter.play();
        }
        return node;
    }

    private remove(node: Node): void {
        this.transient.delete(node);
        if (isValid(node, true)) { node.active = false; node.destroy(); }
    }

    private animate<T extends object>(target: T, build: (sequence: Tween<T>) => Tween<T>): Promise<void> {
        if (this.disposed) return Promise.resolve();
        return new Promise(resolve => {
            let sequence: Tween<T>;
            const finish = (): void => { this.jobs.delete(job); resolve(); };
            const job = { stop: (): void => { sequence.stop(); finish(); } };
            sequence = build(tween(target)).call(finish);
            this.jobs.add(job); sequence.start();
        });
    }

    /** Uses the same cancellable playback lifecycle as piece effects. */
    async hitObstacle(node: Node, destroyed: boolean): Promise<void> {
        await this.animate(node, sequence => sequence.to(.07, { scale: new Vec3(1.14, .9, 1) })
            .to(.09, { scale: new Vec3(.94, 1.08, 1) })
            .to(.1, { scale: destroyed ? new Vec3(0, 0, 1) : new Vec3(1, 1, 1) }));
    }

    async growFixture(node: Node, completed: boolean): Promise<void> {
        await this.animate(node, sequence => sequence.to(.12, { scale: new Vec3(completed ? 1.3 : 1.14, completed ? 1.3 : 1.14, 1) })
            .to(.16, { scale: new Vec3(1, 1, 1) }));
    }

    play(node: Node, clip?: string, speed?: number): Promise<void> {
        if (this.disposed || !isValid(node, true)) return Promise.resolve();
        const animation = node.getComponent(Animation);
        const name = clip || animation?.clips[0]?.name;
        if (!animation || !name || !animation.getState(name)) {
            return Promise.reject(new Error('缺少动画状态：' + node.name + '/' + name));
        }
        // Replacing a clip must release its waiter, even though Cocos emits STOP rather than FINISHED.
        this.playing.get(node)?.();
        const state = animation.getState(name)!;
        state.speed=speed ?? state.clip.speed;
        return new Promise(resolve => {
            let completed = false;
            const finish = (): void => {
                if (completed) return;
                completed = true;
                if (isValid(animation, true)) {
                    animation.off(Animation.EventType.FINISHED, onEnd);
                    animation.off(Animation.EventType.STOP, onEnd);
                }
                if (isValid(node, true)) node.off(Node.EventType.NODE_DESTROYED, finish);
                if (this.playing.get(node) === finish) this.playing.delete(node);
                this.jobs.delete(job); resolve();
            };
            // Cocos queues animation events. Ignore an old STOP if this same state has already restarted.
            const onEnd = (_event: string, ended: unknown): void => { if (ended === state && !state.isPlaying) finish(); };
            const job = { stop: (): void => {
                // A parent component can be destroyed after its children's Animation internals.
                if (isValid(animation, true)) animation.stop();
                finish();
            } };
            this.jobs.add(job);
            this.playing.set(node, finish);
            animation.on(Animation.EventType.FINISHED, onEnd);
            animation.on(Animation.EventType.STOP, onEnd);
            node.once(Node.EventType.NODE_DESTROYED, finish);
            animation.play(name);
        });
    }

    private own(task: Promise<void>): void {
        this.pending.add(task);
        void task.then(() => this.pending.delete(task), error => {
            this.pending.delete(task);
            if (!this.disposed) console.error('[BoardFeedback] 动画播放失败。', error);
        });
    }

    async settle(): Promise<void> { await Promise.all(Array.from(this.pending)); }

    delay(seconds: number): Promise<void> {
        return this.animate({ t: 0 }, track => track.to(seconds, { t: 1 }));
    }

    async harvestIntro(node: Node): Promise<void> {
        const art = this.assets?.victory; if (!art || this.disposed) { node.destroy(); return; }
        this.stats.harvestIntros++; this.transient.add(node); this.sound('harvest');
        node.addComponent(Animation).clips = [art.intro];
        node.active = false;
        try {
            await this.delay(0.2); if (this.disposed) return;
            node.active = true; await this.play(node, art.intro.name);
        }
        finally { this.remove(node); }
        if (this.disposed) return;
        const frame = this.spawn(art.celebration, this.boardEffects, Vec3.ZERO);
        frame.setScale(600 / 640, 600 / 640, 1);
        try { await this.play(frame); } finally { this.remove(frame); }
    }

    /** Authored spare-step arc: .33 hold/scale, .33 rise, .33 arrive. Arrival starts before fade ends. */
    async flyVictoryStar(source: Vec3, target: Vec3, onArrive: () => void): Promise<void> {
        const art = this.assets?.special, victory = this.assets?.victory;
        if (!art || !victory || this.disposed) return;
        const destination = this.screenEffects.getComponent(UITransform)!.convertToNodeSpaceAR(
            this.boardEffects.getComponent(UITransform)!.convertToWorldSpaceAR(target));
        const node = this.spawn(art.star, this.screenEffects, source);
        this.stats.harvestSteps++; this.sound('step');
        node.getComponent(Animation)!.play(victory.launch.name);
        try {
            await this.animate(node, track => track.to(0.33, { position: source })
                .to(0.33, { position: new Vec3((source.x + destination.x) / 2, source.y + 500, 0) })
                .to(0.33, { position: destination }));
            if (!this.disposed) {
                onArrive();
                // The next phase starts at arrival, while the authored arrival sparkle finishes independently.
                this.own(this.play(node, art.arrive.name).finally(() => this.remove(node)));
            }
        } catch (error) { this.remove(node); throw error; }
    }

    select(pieces: SelectedPiece[], _color: Color, hint: boolean): void {
        const ids = new Set(pieces.map(piece => piece.id));
        for (const [id, entry] of this.selection) {
            if (ids.has(id)) continue;
            if (!isValid(entry.piece, true)) { this.selection.delete(id); continue; }
            const animation = entry.piece.getComponent(Animation);
            if (animation && isValid(animation, true)) animation.stop();
            const visual = entry.piece.getChildByName('PieceVisual');
            if (visual && isValid(visual, true)) {
                visual.setPosition(Vec3.ZERO); visual.setScale(Vec3.ONE); visual.angle = 0;
            }
            this.selection.delete(id);
            this.idleSpecial(entry.piece);
        }
        for (const piece of pieces) {
            const previous = this.selection.get(piece.id);
            if (!previous && this.assets) piece.node.getComponent(Animation)?.play(this.assets.selected.name);
            if (!hint && (!previous || previous.hint)) { this.stats.selections++; this.sound('select'); }
            this.selection.set(piece.id, { piece: piece.node, hint });
        }

        const segments = new Set<string>();
        for (let index = 1; index < pieces.length; index++) {
            const start = pieces[index - 1], end = pieces[index];
            const id = start.id + '>' + end.id;
            segments.add(id);
            if (!this.assets || this.connections.has(id)) continue;
            const delta = end.point.clone().subtract(start.point);
            const node = this.spawn(this.assets.connection, this.connectionLayer,
                start.point.clone().add(end.point).multiplyScalar(0.5), false);
            node.name = 'Connection_' + id;
            node.angle = Math.atan2(delta.y, delta.x) * 180 / Math.PI;
            // The original board uses 80-unit cells, a 136x34 beam and an 80-wide emitter.
            // Original horizontal and diagonal segments use the same beam width; only the angle changes.
            node.setScale(100 / 80, 100 / 80, 1);
            const animation = node.getComponent(Animation)!;
            animation.once(Animation.EventType.FINISHED, () => {
                if (!this.disposed && isValid(node, true) && node.active) animation.play(animation.clips[1]!.name);
            });
            // The Cocos importer uses the file stem as the runtime clip name. Read it from the asset.
            animation.play(animation.clips[0]!.name);
            this.connections.set(id, node);
        }
        for (const [id, node] of this.connections) if (!segments.has(id)) { this.remove(node); this.connections.delete(id); }
    }

    clearSelection(): void { this.select([], Color.WHITE, false); this.previewSpecials([]); }

    private idleSpecial(node: Node): void {
        // A generated star may arrive during landing. Add its marker immediately, then start idle after landing.
        if (!this.disposed && !this.playing.has(node) && this.assets?.special && isValid(node, true) && node.activeInHierarchy
            && this.specialPieces.has(node) && !Array.from(this.selection.values()).some(entry => entry.piece === node)) {
            const animation = node.getComponent(Animation), name = this.assets.special.idle.name;
            if (animation && !animation.getState(name)?.isPlaying) animation.play(name);
        }
    }

    /** Restore loops after the hierarchy is active; do not replay arrival or restart a running clip. */
    resumeSpecial(node: Node): void {
        if (this.disposed || !isValid(node, true) || !node.activeInHierarchy || !this.specialPieces.has(node)) return;
        const animation = node.getChildByName('SpecialMarker')?.getComponent(Animation), clip = animation?.clips[0];
        if (animation && clip && !animation.getState(clip.name)?.isPlaying) animation.play(clip.name);
        this.idleSpecial(node);
    }

    decorateSpecial(node: Node, effect: SpecialEffect): void {
        const art = this.assets?.special; if (!art || this.disposed || !isValid(node, true)) return;
        this.specialPieces.add(node);
        if (!node.getChildByName('SpecialMarker')) {
            const prefab = effect === 'cross' ? art.crossMarker : effect === 'burst' ? art.burstMarker : art.lineMarker;
            const marker = this.spawn(prefab, node, Vec3.ZERO, false); marker.name = 'SpecialMarker';
            marker.setScale(1.25, 1.25, 1); if (effect === 'vertical') marker.angle = 90;
        }
        this.resumeSpecial(node);
    }

    previewSpecials(pieces: Node[]): void {
        const art = this.assets?.special;
        for (const [piece, marker] of this.previewMarkers) if (!pieces.includes(piece)) {
            this.remove(marker); this.previewMarkers.delete(piece);
        }
        if (!art || this.disposed) return;
        for (const piece of pieces) {
            if (this.previewMarkers.has(piece)) continue;
            const marker = this.spawn(art.star, piece, Vec3.ZERO, false);
            marker.name = 'SpecialCreationPreview'; marker.setScale(1.25, 1.25, 1);
            marker.getComponent(Animation)!.play(art.preview.name);
            this.previewMarkers.set(piece, marker); this.stats.specialPreviews++;
        }
    }

    async flySpecial(source: Vec3, target: Vec3, onArrive?: () => void): Promise<void> {
        const art = this.assets?.special; if (!art || this.disposed) return;
        await this.animate({ t: 0 }, track => track.to(0.1, { t: 1 }));
        if (this.disposed) return;
        const node = this.spawn(art.star, this.boardEffects, source); node.setScale(1.25, 1.25, 1);
        this.stats.specialFlights++;
        try {
            await this.play(node, art.fly.name); if (this.disposed) return;
            this.sound('star');
            await this.animate(node, track => track.to(target.clone().subtract(source).length() / 1200,
                { position: target }, { easing: 'backIn' }));
            if (!this.disposed) {
                // Original showStarFlyEffect invokes addEffect as linkStarOver begins, not after its fade-out.
                onArrive?.(); await this.play(node, art.arrive.name);
            }
        } finally { this.remove(node); }
    }

    triggerSpecials(effects: Array<{ point: Vec3; effect: SpecialEffect }>): void {
        const art = this.assets?.special; if (!art || this.disposed) return;
        for (const effect of effects) {
            this.stats.specialTriggers++;
            this.sound(effect.effect === 'cross' ? 'cross' : effect.effect === 'burst' ? 'burst' : 'line');
            const angles = effect.effect === 'cross' ? [0, 90] : [effect.effect === 'vertical' ? 90 : 0];
            for (const angle of angles) {
                const node = this.spawn(effect.effect === 'burst' ? art.burst : art.line, this.boardEffects, effect.point);
                node.angle = angle;
                const scale = effect.effect === 'burst' ? 1.25 : 600 / 640;
                node.setScale(scale, scale, 1);
                this.own(this.play(node).finally(() => this.remove(node)));
            }
        }
    }

    private async burst(point: Vec3): Promise<void> {
        if (!this.assets || this.disposed) return;
        const node = this.spawn(this.assets.clear, this.boardEffects, point);
        node.setScale(100 / 80, 100 / 80, 1);
        this.stats.bursts++;
        try { await this.play(node); }
        finally { this.remove(node); }
    }

    private async score(point: Vec3, value = 50): Promise<void> {
        if (!this.assets || this.disposed) return;
        const node = this.spawn(this.assets.score, this.boardEffects, new Vec3(point.x, point.y + 40, 0));
        const label = node.getComponentInChildren(Label)!; label.string = String(value);
        if (value > 50 && this.assets.special) { label.font = this.assets.special.bonusFont; node.setScale(1.2, 1.2, 1); }
        try { await this.play(node); }
        finally { this.remove(node); }
    }

    private async flight(point: Vec3, destination?: Vec3): Promise<void> {
        if (!this.assets || this.disposed) return;
        const start = this.screenEffects.getComponent(UITransform)!.convertToNodeSpaceAR(
            this.boardEffects.getComponent(UITransform)!.convertToWorldSpaceAR(point));
        const target = destination || this.collectionTarget();
        const node = this.spawn(this.assets.collection, this.screenEffects, start);
        this.stats.flights++;
        if (destination) this.stats.scoreFlights++;
        try {
            const duration=Math.max(.18,Math.min(.42,target.clone().subtract(start).length()/2200));
            await this.animate(node, track => track.to(duration, { position: target }));
        } finally { this.remove(node); }
    }

    async clear(pieces: ClearPiece[]): Promise<void> {
        this.clearSelection(); this.sound('clear'); this.stats.clears++;
        for (const piece of pieces) {
            // Original clearLinks starts every hide/burst together, without stagger or a scale-up first.
            this.own(this.play(piece.node, this.assets?.hide.name).then(() => {
                // The original returns the item to its pool immediately on FINISHED. Disable it now,
                // before the board rebuild, so Cocos cannot restore its bind pose for an extra frame.
                if (isValid(piece.node, true)) piece.node.active = false;
            }));
            this.own(this.score(piece.point, piece.score));
            this.own(this.burst(piece.point).then(() => this.flight(piece.point, piece.destination)));
        }
        // The hide clip lasts .083s. Refill once it has disappeared; particles finish alongside it.
        await this.animate({ elapsed: 0 }, track => track.to(0.15, { elapsed: 1 }));
    }

    async moveFixtureAlong(node: Node, points: Vec3[], arcGaps = true): Promise<void> {
        if (points.length < 2) return;
        node.setPosition(points[0]);
        await this.animate(node, track => {
            for (let i = 1; i < points.length; i++) {
                const point = points[i], from = points[i - 1];
                if (arcGaps && point.clone().subtract(from).length() > 150) {
                    const mid = new Vec3((from.x + point.x) / 2 + 70, (from.y + point.y) / 2 + 35, 0);
                    track = track.to(.18, { position: mid }, { easing: 'quadOut' }).to(.18, { position: point }, { easing: 'quadIn' });
                } else track = track.to(Math.max(.06, .8 / points.length), { position: point });
            }
            return track;
        });
    }

    /** Cargo and rescued companions travel without ordinary piece animation clips. */
    async moveFixture(node: Node, from: Vec3, target: Vec3, roll = false): Promise<void> {
        node.setPosition(from);
        const duration = Math.max(.15, Math.min(.4, target.clone().subtract(from).length() / 1800));
        await this.animate(node, track => track.to(duration, { position: target, ...(roll ? { angle: -180 } : {}) }, { easing: 'quadInOut' }));
    }

    async fall(node: Node, from: Vec3, target: Vec3): Promise<void> {
        node.setPosition(from);
        const duration=Math.max(.1,Math.min(.28,target.clone().subtract(from).length()/2200));
        await this.animate(node, track => track.to(duration,
            { position: target }, { easing: 'quadIn' }));
        if (!this.disposed && this.assets) { await this.play(node, this.assets.landing.name,1.5); this.idleSpecial(node); }
    }

    async reveal(points: Vec3[], tiles: Node[], _color: Color, device: Node): Promise<void> {
        if (points.length === 0 || this.disposed) return;
        this.stats.bridges++; this.sound('bridge');
        const animations = points.map(point => this.burst(point));
        tiles.forEach((tile, index) => {
            // Mirrored corners use a negative X scale. Reveal must preserve their authored transform.
            const scale = tile.scale.clone();
            tile.setScale(scale.x * .1, scale.y * .1, scale.z);
            animations.push(this.animate(tile, track => track.delay(index * 0.07)
                .to(0.3, { scale }, { easing: 'backOut' })));
        });
        if (device.active) animations.push(this.animate(device, track => track.to(0.15, { scale: new Vec3(1.3, 1.3, 1) })
            .to(0.25, { scale: Vec3.ONE.clone() }, { easing: 'backOut' })));
        await Promise.all(animations);
    }

    dispose(): void {
        this.disposed = true;
        for (const job of Array.from(this.jobs)) job.stop();
        for (const entry of this.selection.values()) if (isValid(entry.piece, true)) {
            const animation=entry.piece.getComponent(Animation);
            if(animation&&isValid(animation,true))animation.stop();
        }
        this.selection.clear();
        for(const node of this.connections.values())this.remove(node);
        for(const node of this.previewMarkers.values())this.remove(node);
        this.connections.clear();this.previewMarkers.clear();
        for (const node of Array.from(this.transient)) this.remove(node);
        if(isValid(this.audio,true))this.audio.stop();
    }
}
