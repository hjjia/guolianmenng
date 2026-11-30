/** Pure presentation geometry. Distances are shared across tiles; no gameplay state is changed. */
export interface RoutePoint { x: number; y: number; }
export interface RouteFlowPart {
    kind: 'straight' | 'corner';
    center: RoutePoint;
    from: RoutePoint;
    to: RoutePoint;
    angle: number;
    radius: number;
    turn: number;
    distance: number;
    length: number;
    open: boolean;
}
export interface RouteFlowPath { parts: RouteFlowPart[]; length: number; }
const distance = (a: RoutePoint, b: RoutePoint) => Math.hypot(b.x - a.x, b.y - a.y);
const direction = (a: RoutePoint, b: RoutePoint): RoutePoint => {
    const size = distance(a, b);
    return { x: (b.x - a.x) / size, y: (b.y - a.y) / size };
};

/** Trim adjoining straights at each circular bend so geometry and flow phase meet exactly. */
export function routeFlowPath(points: readonly RoutePoint[], open: readonly boolean[], cornerRadius: number): RouteFlowPath {
    if (points.length < 2) return { parts: [], length: 0 };
    const vertices: { point: RoutePoint; edgeOpen: boolean }[] = [{ point: points[0], edgeOpen: true }];
    let edgeOpen = true;
    for (let i = 1; i < points.length; i++) {
        edgeOpen &&= open[i - 1] !== false;
        if (distance(vertices[vertices.length - 1].point, points[i]) < .00001) continue;
        const previous = vertices[vertices.length - 1].point, next = points[i + 1];
        const sameDirection = next && Math.abs((points[i].x - previous.x) * (next.y - points[i].y)
            - (points[i].y - previous.y) * (next.x - points[i].x)) < .00001
            && (points[i].x - previous.x) * (next.x - points[i].x) + (points[i].y - previous.y) * (next.y - points[i].y) > 0;
        if (sameDirection && (open[i] !== false) === edgeOpen) continue;
        vertices.push({ point: points[i], edgeOpen });
        edgeOpen = true;
    }
    if (vertices.length < 2) return { parts: [], length: 0 };
    const bends = vertices.map((vertex, index) => {
        const p = vertex.point;
        if (!index || index === vertices.length - 1) return { entry: p, exit: p, radius: 0, turn: 0, center: p, angle: 0 };
        const a = vertices[index - 1].point, b = vertices[index + 1].point;
        const incoming = direction(a, p), outgoing = direction(p, b), cross = incoming.x * outgoing.y - incoming.y * outgoing.x;
        const radius = Math.abs(cross) < .00001 ? 0 : Math.max(0, Math.min(cornerRadius, distance(a, p) / 2, distance(p, b) / 2));
        const entry = { x: p.x - incoming.x * radius, y: p.y - incoming.y * radius };
        const exit = { x: p.x + outgoing.x * radius, y: p.y + outgoing.y * radius };
        return { entry, exit, radius, turn: Math.sign(cross),
            center: { x: entry.x + outgoing.x * radius, y: entry.y + outgoing.y * radius }, angle: Math.atan2(incoming.y, incoming.x) };
    });
    const parts: RouteFlowPart[] = [];
    let travelled = 0;
    for (let i = 1; i < vertices.length; i++) {
        const from = bends[i - 1].exit, to = bends[i].entry, size = distance(from, to);
        if (size > .00001) {
            parts.push({ kind: 'straight', from, to, center: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
                angle: Math.atan2(to.y - from.y, to.x - from.x), radius: 0, turn: 0, distance: travelled, length: size, open: vertices[i].edgeOpen });
            travelled += size;
        }
        const bend = bends[i];
        if (bend.radius > 0) {
            const length = bend.radius * Math.PI / 2;
            parts.push({ kind: 'corner', from: bend.entry, to: bend.exit, center: bend.center, angle: bend.angle,
                radius: bend.radius, turn: bend.turn, distance: travelled, length, open: vertices[i].edgeOpen && vertices[i + 1].edgeOpen });
            travelled += length;
        }
    }
    return { parts, length: travelled };
}

/** Same physical piece shares one renderer, including shared prefixes and merged rescue trails. */
export function routeFlowPartKey(part: RouteFlowPart): string {
    return [part.kind, part.from.x, part.from.y, part.to.x, part.to.y, part.radius, part.turn]
        .map(value => typeof value === 'number' ? Math.round(value * 10000) / 10000 : value).join(':');
}

/** Split partial straight overlaps at shared endpoints so merged trails draw each span only once. */
export function splitSharedRouteSpans(paths: readonly RouteFlowPath[]): RouteFlowPath[] {
    const lines = new Map<string, RoutePoint[]>();
    const lineKey = (part: RouteFlowPart): string => {
        const horizontal = Math.abs(part.to.y - part.from.y) < .00001;
        return [horizontal ? 'x' : 'y', Math.round((horizontal ? part.from.y : part.from.x) * 10000),
            Math.sign(horizontal ? part.to.x - part.from.x : part.to.y - part.from.y)].join(':');
    };
    for (const path of paths) for (const part of path.parts) if (part.kind === 'straight') {
        const key = lineKey(part), ends = lines.get(key) || [];
        ends.push(part.from, part.to); lines.set(key, ends);
    }
    return paths.map(path => ({ length: path.length, parts: path.parts.flatMap(part => {
        if (part.kind === 'corner') return [part];
        const d = direction(part.from, part.to);
        const cuts = Array.from(new Set([0, part.length, ...lines.get(lineKey(part))!
            .map(point => (point.x - part.from.x) * d.x + (point.y - part.from.y) * d.y)
            .filter(value => value > .00001 && value < part.length - .00001)]))
            .sort((a, b) => a - b);
        return cuts.slice(1).flatMap((end, index) => {
            const start = cuts[index];
            if (end - start < .00001) return [];
            const from = { x: part.from.x + start * d.x, y: part.from.y + start * d.y };
            const to = { x: part.from.x + end * d.x, y: part.from.y + end * d.y };
            return [{ ...part, from, to, center: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
                distance: part.distance + start, length: end - start }];
        });
    }) }));
}
