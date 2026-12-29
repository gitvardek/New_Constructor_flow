import { useExpressions } from "../../../utils/useExpressions"

const { expressionsReplace, calculateFromString } = useExpressions()
const ECO_CABINET = 5168676
const KIT_IDS = [12687748, 12687753]

type Segment = { height: number, error?: unknown }
type Grid = { productID?: number, fasades?: Segment[][] }
type Option = { id: string | number | null, active: boolean, visible: boolean }
type Catalog = Record<number, { CONDITIONS?: string }>

export const isEcoStraightener = (product: number, id: string | number | null) =>
    Number(product) === ECO_CABINET && KIT_IDS.includes(Number(id))

// У раздвижных дверей каждый сегмент попадает в FASADE_POSITIONS отдельно.
export function ecoFacadeRange(grid?: Grid) {
    if (Number(grid?.productID) !== ECO_CABINET) return

    const heights = (grid?.fasades ?? []).flat()
        .filter(segment => !segment.error)
        .map(segment => Number(segment.height))
        .filter(height => Number.isFinite(height) && height > 0)

    return heights.length ? {
        "#FASADE_HEIGHT_MIN#": Math.min(...heights),
        "#FASADE_HEIGHT_MAX#": Math.max(...heights),
    } : null
}

export function syncEcoStraighteners(product: number, options: Option[], catalog: Catalog, grid?: Grid) {
    if (Number(product) !== ECO_CABINET || !options?.length) return false

    const range = ecoFacadeRange(grid)
    let changed = false
    for (const option of options) {
        if (!isEcoStraightener(product, option.id)) continue

        const condition = catalog[Number(option.id)]?.CONDITIONS
        if (!condition) continue
        const available = !!range && calculateFromString(expressionsReplace(condition, range)) === true
        if (option.active !== available) changed = true
        option.active = option.visible = available
    }
    return changed
}
