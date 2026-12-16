import { UM_DRAWERS_IDS, UM_PARAMS } from "../../../utils/Const.ts"

export const isLowArea = (height: number) => height < UM_PARAMS.MIN_SECTION_TO_FILLINGS_HEIGHT

export function validHeight(value: unknown): boolean {
    return (typeof value === "number" || typeof value === "string")
        && Number.isFinite(Number(value)) && Number(value) > 0
}

type HeightOption = { height: number, min?: number, max?: number }
type HeightCheck = { options: HeightOption[], reason?: string }

// Высота корпуса ограничена областью, фасад может заходить на панели корпуса.
export function lowAreaOptions(product: any, group: number, areaHeight: number, facadeHeight: number): HeightCheck {
    const universal = UM_DRAWERS_IDS.UNIVERSAL.includes(group)
    const drawer = universal || UM_DRAWERS_IDS.OUTER.includes(group) || !!product.MIN_FASADE_SIZE
    const candidates = universal
        ? Object.entries(product.DROWER_FASADE_HEIGHT ?? {}).map(([height, range]: [string, any]) =>
            ({ height, min: range?.min, max: range?.max }))
        : [{ height: product.height, min: product.MIN_FASADE_SIZE, max: product.MAX_FASADE_SIZE }]

    const valid = candidates.filter(({ height, min, max }) => validHeight(height)
        && (!drawer || (validHeight(min) && validHeight(max) && Number(min) <= Number(max))))
    if (!valid.length) return { options: [], reason: drawer
        ? "Некорректная высота ящика или диапазон фасада"
        : "В каталоге не указана корректная высота" }

    const bodies = valid.filter(item => Number(item.height) <= areaHeight)
    if (!bodies.length) return { options: [], reason: `Нужно минимум ${Math.min(...valid.map(item => Number(item.height)))} мм по высоте, доступно ${areaHeight} мм` }
    const options = bodies.filter(item => !drawer || Number(item.min) <= facadeHeight)
        .map(({ height, min, max }) => drawer
            ? { height: Number(height), min: Number(min), max: Number(max) }
            : { height: Number(height) })
        .sort((a, b) => a.height - b.height)
    if (!options.length) return { options, reason: `Для фасада нужно минимум ${Math.min(...bodies.map(item => Number(item.min)))} мм, доступно ${facadeHeight} мм` }
    return { options }
}
