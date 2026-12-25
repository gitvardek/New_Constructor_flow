<script setup lang="ts">
import { computed, inject, watch } from "vue";
import { UM_ENGINE_KEY } from "../../ts/umEngineContext";
import { useRoomOptions } from "@/components/left-menu/option/roomOptions/useRoomOptons";
import Plinth from "@/components/right-menu/customiser-pages/FigureRightPage/Plinth/Plinth.vue";
import { EMPTY_PLINTH_ID, PLASTIC_LEG_HEIGHT } from "@/components/UMconstructor/utils/Const";
import type { TPlinthActions } from "@/types/types";

const { UM_STORE: store, BUILDER } = inject(UM_ENGINE_KEY)!;
const config = store.getUMData().CONFIG;
const room = useRoomOptions();
const hasLegs = computed(() => config.OPTIONS.some(opt => opt.active && PLASTIC_LEG_HEIGHT[Number(opt.id)]));
const plinthId = computed(() => Number(room.getGlobalOptions.plinth.id));

watch(hasLegs, (active, previous) => {
  if (!active) {
    store.plinthDraft = null;
    return;
  }

  const draft: TPlinthActions = BUILDER.createPlinthParams();
  // При открытии восстанавливаем выбор, при повторном включении оставляем только переднюю сторону.
  if (previous === undefined) {
    for (const key of Object.keys(draft) as (keyof TPlinthActions)[]) {
      draft[key].value = config.PLINTH_ACTIONS?.[key]?.value ?? draft[key].value;
    }
  }
  store.plinthDraft = draft;
}, { immediate: true });

const toggle = (value: boolean, key: string) => {
  if (store.plinthDraft) store.plinthDraft[key as keyof TPlinthActions].value = value;
};
</script>

<template>
  <section v-if="store.plinthDraft && plinthId && plinthId !== EMPTY_PLINTH_ID" class="UM no-select">
    <div class="UM actions-sections-header">
      <h1>Плинтус</h1>
    </div>
    <Plinth :data="store.plinthDraft" @change="toggle" />
  </section>
</template>
