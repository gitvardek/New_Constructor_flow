import { BufferGeometry, Float32BufferAttribute, MathUtils, Triangle, Vector3 } from 'three'

type Edge = { a: number, b: number, normal: Vector3, shared: boolean, sharp: boolean }
type Axis = 'x' | 'y' | 'z'

const lowerBound = (ids: number[], points: Vector3[], axis: Axis, value: number) => {
    let low = 0, high = ids.length
    while (low < high) {
        const mid = (low + high) >>> 1
        if (points[ids[mid]][axis] < value) low = mid + 1
        else high = mid
    }
    return low
}

// После CSG длинному ребру AB могут соответствовать несколько отрезков AC, CD, DB.
// Ищем точки разбиения только среди концов рёбер, оставшихся без пары.
const splitUnpaired = (
    edges: Edge[],
    points: Vector3[],
    tolerance: number,
    add: (a: number, b: number, normal: Vector3) => void
) => {
    if (!edges.length) return
    const ids = new Set<number>()
    for (const { a, b } of edges) {
        ids.add(a)
        ids.add(b)
    }
    const axes: Axis[] = ['x', 'y', 'z']
    const sorted = axes.map(axis => ({
        axis, ids: [...ids].sort((a, b) => points[a][axis] - points[b][axis])
    }))
    const direction = new Vector3(), offset = new Vector3()
    for (const { a, b, normal } of edges) {
        const start = points[a], end = points[b]
        // Берём самый короткий диапазон кандидатов по одной из трёх координат.
        let candidates = sorted[0].ids, from = 0, to = candidates.length
        for (const { axis, ids } of sorted) {
            const lo = lowerBound(ids, points, axis, Math.min(start[axis], end[axis]) - tolerance)
            const hi = lowerBound(ids, points, axis, Math.max(start[axis], end[axis]) + tolerance)
            if (hi - lo < to - from) {
                candidates = ids
                from = lo
                to = hi
            }
        }
        direction.subVectors(end, start)
        const length = direction.length()
        direction.normalize()
        const cuts: { id: number, distance: number }[] = []
        for (let i = from; i < to; i++) {
            const id = candidates[i]
            if (id === a || id === b) continue
            offset.subVectors(points[id], start)
            const distance = offset.dot(direction)
            if (distance <= tolerance || distance >= length - tolerance) continue
            if (offset.addScaledVector(direction, -distance).lengthSq() <= tolerance * tolerance) {
                cuts.push({ id, distance })
            }
        }
        let previous = a
        for (const { id } of cuts.sort((p, q) => p.distance - q.distance)) {
            add(previous, id, normal)
            previous = id
        }
        add(previous, b, normal)
    }
}

export class FasadeEdgesGeometry extends BufferGeometry {
    constructor(source?: BufferGeometry, thresholdAngle = 10, tolerance = 0.01) {
        super()
        // BufferGeometry.clone() создаёт пустой экземпляр перед copy().
        if (!source) return
        const position = source.getAttribute('position')
        const index = source.getIndex()
        const points: Vector3[] = []
        const vertices = new Map<string, number>()
        const edges = new Map<string, Edge>()
        const threshold = Math.cos(MathUtils.degToRad(thresholdAngle))

        // Объединяем вершины по координатам независимо от швов UV и нормалей материала.
        const vertex = (i: number) => {
            const p = new Vector3().fromBufferAttribute(position, index ? index.getX(i) : i)
            const key = [p.x, p.y, p.z].map(v => Math.round(v / tolerance)).join(',')
            const existing = vertices.get(key)
            if (existing !== undefined) return existing
            const id = points.push(p) - 1
            vertices.set(key, id)
            return id
        }
        const add = (a: number, b: number, normal: Vector3) => {
            const key = a < b ? a + ':' + b : b + ':' + a
            const edge = edges.get(key)
            if (!edge) {
                edges.set(key, { a, b, normal, shared: false, sharp: false })
            } else {
                edge.shared = true
                if (normal.dot(edge.normal) < threshold) edge.sharp = true
            }
        }
        const { start, count } = source.drawRange
        const end = Math.min(start + count, index ? index.count : position.count)
        for (let i = start; i + 2 < end; i += 3) {
            const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2)
            if (a === b || b === c || a === c) continue
            const normal = Triangle.getNormal(points[a], points[b], points[c], new Vector3())
            if (!normal.lengthSq()) continue
            add(a, b, normal)
            add(b, c, normal)
            add(c, a, normal)
        }

        const unpaired: Edge[] = []
        for (const [key, edge] of edges) {
            if (!edge.shared) {
                unpaired.push(edge)
                edges.delete(key)
            }
        }
        splitUnpaired(unpaired, points, tolerance, add)

        const lines: number[] = []
        for (const { a, b, shared, sharp } of edges.values()) {
            if (shared && !sharp) continue
            points[a].toArray(lines, lines.length)
            points[b].toArray(lines, lines.length)
        }
        this.setAttribute('position', new Float32BufferAttribute(lines, 3))
    }
}
