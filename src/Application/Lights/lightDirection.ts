import * as THREE from "three"
import { ILightDirection } from "@/types/interfases"

export const DEFAULT_ENVIRONMENT_INTENSITY = 0.8

/**
 * Направление направленного источника света: азимут — поворот вокруг комнаты, высота — угол
 * над горизонтом. Вместе они задают, с какой стороны падают тени и насколько они длинные.
 *
 * Азимут отсчитывается от оси +Z по часовой стрелке, если смотреть сверху: 0° — свет спереди,
 * 90° — справа, 180° — сзади, 270° — слева.
 */

/** Свет сверху-сбоку: тени заметны, но не растянуты через всю комнату */
export const DEFAULT_LIGHT_DIRECTION: ILightDirection = { azimuth: 55, elevation: 60 }

/**
 * Совсем низкий источник тянет тень через всю комнату и почти не освещает горизонтальные
 * поверхности, отвесный — прижимает её под фасады и делает картинку плоской
 */
export const ELEVATION_LIMITS = { min: 0, max: 90 }

const normalizeAngle = (value: unknown, fallback: number, min?: number, max?: number): number => {
    // Пустое значение — это «параметра нет», а не ноль градусов
    const parsed = value === null || value === undefined || value === '' ? NaN : Number(value)

    if (!Number.isFinite(parsed)) {
        return fallback
    }

    if (min !== undefined && max !== undefined) {
        return THREE.MathUtils.clamp(parsed, min, max)
    }

    // Азимут закольцован: 370° — это 10°
    return ((parsed % 360) + 360) % 360
}

/** Поворот вокруг вертикальной оси: значение закольцовано, 370° — это 10° */
export const normalizeAzimuth = (value: unknown, fallback = 0): number =>
    normalizeAngle(value, fallback)

/** Проекты, сохранённые до появления параметра, и значения вне диапазона приводим к умолчанию */
export const normalizeLightDirection = (value: Partial<ILightDirection> | null | undefined): ILightDirection => ({
    azimuth: normalizeAngle(value?.azimuth, DEFAULT_LIGHT_DIRECTION.azimuth),
    elevation: normalizeAngle(
        value?.elevation,
        DEFAULT_LIGHT_DIRECTION.elevation,
        ELEVATION_LIMITS.min,
        ELEVATION_LIMITS.max,
    ),
})

/** Единичный вектор от центра комнаты к источнику света */
export const directionToVector = (
    { azimuth, elevation }: ILightDirection,
    target: THREE.Vector3 = new THREE.Vector3(),
): THREE.Vector3 => {
    const phi = THREE.MathUtils.degToRad(azimuth)
    const theta = THREE.MathUtils.degToRad(elevation)
    const horizontal = Math.cos(theta)

    return target.set(Math.sin(phi) * horizontal, Math.sin(theta), Math.cos(phi) * horizontal)
}
