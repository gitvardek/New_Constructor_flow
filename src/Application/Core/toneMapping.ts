import * as THREE from "three"

export type TToneMappingItem = {
    value: number
    label: string
    /**
     * Экспозиция подобрана замером при стандартном освещении (ползунки 5 и 1.5, окружение без
     * «Отражения»): средняя яркость кадра у всех режимов одна и та же, поэтому переключение
     * меняет характер картинки, а не её яркость. У NoToneMapping экспозиция не применяется
     */
    exposure: number
}

export const TONE_MAPPING_LIST: TToneMappingItem[] = [
    { value: THREE.NoToneMapping, label: "Без тонирования", exposure: 1 },
    { value: THREE.LinearToneMapping, label: "Linear", exposure: 0.55 },
    { value: THREE.ReinhardToneMapping, label: "Reinhard", exposure: 1.2 },
    { value: THREE.CineonToneMapping, label: "Cineon", exposure: 0.6 },
    { value: THREE.ACESFilmicToneMapping, label: "ACES Filmic", exposure: 0.55 },
    { value: THREE.AgXToneMapping, label: "AgX", exposure: 0.8 },
    { value: THREE.NeutralToneMapping, label: "Neutral", exposure: 0.6 },
]

// Khronos PBR Neutral создан для показа товаров: сохраняет цвет материала как в каталоге,
// а Reinhard уводит белый в серый и снижает насыщенность
export const DEFAULT_TONE_MAPPING = THREE.NeutralToneMapping

const findToneMapping = (value: unknown): TToneMappingItem | undefined =>
    TONE_MAPPING_LIST.find(item => item.value === Number(value))

const DEFAULT_ITEM = findToneMapping(DEFAULT_TONE_MAPPING)!

// Проекты, сохранённые до появления параметра, а также значения вне списка приводим
// к режиму по умолчанию
export const normalizeToneMapping = (value: unknown): number =>
    (findToneMapping(value) ?? DEFAULT_ITEM).value

export const getToneMappingLabel = (value: unknown): string =>
    (findToneMapping(value) ?? DEFAULT_ITEM).label

export const getToneMappingExposure = (value: unknown): number =>
    (findToneMapping(value) ?? DEFAULT_ITEM).exposure
