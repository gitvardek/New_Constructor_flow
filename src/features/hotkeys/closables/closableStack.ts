// Слои UI, которые закрывает Esc: выезжающие панели меню и окна внутри них.
// Реестр отдельно от биндинга, потому что слоёв много, а знает каждый только
// свою кнопку закрытия: хоткей один, закрывашек сколько угодно.
// Без Vue — как и весь core/*.

import type { TUnregister } from "../types";

const isDev = (): boolean => !!import.meta.env?.DEV;

export interface TClosable {
    /** Для отладки и предупреждения о дубле регистрации. */
    id: string;
    /** Больше — выше слой, закрывается раньше. Значения — в CLOSE_PRIORITY. */
    priority: number;
    /** Открыт ли слой прямо сейчас. */
    isOpen: () => boolean;
    /** Разрешает закрытие по Esc при вводе в указанном поле панели. */
    allowInInput?: (target: EventTarget | null) => boolean;
    /** Ровно та же команда, что у кнопки закрытия этого слоя. */
    close: () => void;
}

/**
 * Порядок слоёв под Esc. Модальных окон здесь нет: пока открыт MainPopUp или
 * Modal, поиск биндинга обрывается на их exclusive-скоупе popup и до global
 * (где живёт ui.closeTop) не доходит — очерёдность «модалка → меню» получается
 * сама, стеку о ней знать не нужно.
 */
export const CLOSE_PRIORITY = {
    TRANSFORM: 400,
    COMMENTS: 300,
    /** Правое меню — кастомайзер выбранного товара. */
    RIGHT_MENU: 200,
    /** Окно внутри панели левого меню: гаснет раньше самой панели. */
    LEFT_MENU_NESTED: 150,
    /** Выезжающая панель левого меню. */
    LEFT_MENU: 100,
} as const;

export const createClosableStack = () => {
    const items: TClosable[] = [];

    const add = (closable: TClosable): TUnregister => {
        if (isDev() && items.some(item => item.id === closable.id)) {
            console.warn(`[hotkeys] закрывашка "${closable.id}" зарегистрирована дважды — Esc закроет только одну`);
        }

        items.push(closable);

        let released = false;
        return () => {
            if (released) return;
            released = true;
            // Снимаем свою запись, а не последнюю: порядок размонтирования не гарантирован
            const index = items.lastIndexOf(closable);
            if (index !== -1) items.splice(index, 1);
        };
    };

    /** Верхний открытый слой: по приоритету, при равенстве — кто позже зарегистрирован. */
    const getTop = (): TClosable | null => {
        let top: TClosable | null = null;

        for (let i = items.length - 1; i >= 0; i--) {
            const item = items[i];
            if (!item.isOpen()) continue;
            if (!top || item.priority > top.priority) top = item;
        }

        return top;
    };

    /** false — закрывать нечего, событие остаётся свободным. */
    const closeTop = (): boolean => {
        const top = getTop();
        if (!top) return false;

        top.close();
        return true;
    };

    /** Для отладки: что сейчас открыто, сверху вниз. */
    const inspect = (): string[] => items
        .filter(item => item.isOpen())
        .sort((a, b) => b.priority - a.priority)
        .map(item => `${item.id} (${item.priority})`);

    return { add, getTop, closeTop, inspect };
};

export type TClosableStack = ReturnType<typeof createClosableStack>;
