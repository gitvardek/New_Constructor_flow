// Параметры режима stuking: примагничивание объектов друг к другу при
// перетаскивании — горизонтальный зазор и выравнивание верхов. Пороги правятся
// здесь, а сам режим переключают кнопка тулбара и Alt+S: одна команда на обоих
// (HOTKEY_IDS.TOGGLE_STUKING, useQuickActionsToolbar).

import { readonly, ref } from "vue"

// Ref, а не обычное поле: по нему подсвечивается кнопка тулбара
const stuking = ref(true)

export const SNAP_CONFIG = {
    /** Режим включён при старте приложения */
    get stuking(): boolean {
        return stuking.value
    },
    set stuking(value: boolean) {
        stuking.value = value
    },
    /** Горизонтальный зазор до соседа, мм: схлопывается до нуля, он же радиус контакта */
    threshold: 50,
    /** Расхождение граней с соседом в контакте, которое выравнивается вровень, мм */
    faceThreshold: 50,
    /** Разница верхов, при которой объект встаёт на уровень любого модуля сцены, мм */
    topThreshold: 50,
}

/** Состояние режима для UI. */
export const isStukingEnabled = readonly(stuking)

export const toggleStuking = (): boolean => (SNAP_CONFIG.stuking = !SNAP_CONFIG.stuking)
