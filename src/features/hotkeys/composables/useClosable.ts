// Объявляет слой, который Esc закрывает: панель меню или окно внутри неё.
// Снятие — при размонтировании, поэтому панель под v-if ничего не оставляет.

import { getCurrentScope, onScopeDispose } from "vue";
import { closables } from "../runtime";
import type { TClosable } from "../closables/closableStack";
import type { TUnregister } from "../types";

export const useClosable = (closable: TClosable): TUnregister => {
    const release = closables.add(closable);

    if (getCurrentScope()) onScopeDispose(release);

    return release;
};
