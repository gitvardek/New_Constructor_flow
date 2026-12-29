<script lang="ts" setup>
//@ts-nocheck
import { ecoFacadeRange } from "@/components/UMconstructor/utils/ecoStraighteners"
import { onBeforeMount, onBeforeUnmount, inject, ref, defineProps, nextTick, watch } from "vue";
import { useOptions } from "./useOptions";
import { TRootOptionType } from "@/types/types";
import { useEventBus } from "@/store/appliction/useEventBus";
import { UM_ENGINE_KEY, useUMEngineStorage } from "@/components/UMconstructor/ts/umEngineContext.ts";

interface IProps {
  mechanizmList?: [];
  umMechanizm?: boolean;
  element?: any;
  segment?: any;
}

const props = withDefaults(defineProps<IProps>(), {
  umMechanizm: false,
});

const { createOptionList, checkActive } = useOptions();
const eventBus = useEventBus();
// Внутри редактора УМ — стор его сессии.
const UM_STORE = useUMEngineStorage();
const engine = inject(UM_ENGINE_KEY, null);
const optionList = ref([]);

const createList = () => {
  if (!props.umMechanizm) {
    const grid = engine?.UM_STORE.getUMGrid();
    const { data } = createOptionList(grid?.productID ? grid : undefined);

    optionList.value = data;
    return;
  }

  optionList.value = props.mechanizmList;
};

const changeValue = (event: InputEvent, option: TRootOptionType) => {

  if (!props.umMechanizm) {
    const check = event.target!.checked;
    const result = checkActive(option, check);
    // Обязательная группа заблокировала снятие — возвращаем DOM-чекбокс в checked
    if (!check && result) {
      (event.target as HTMLInputElement).checked = true;
      return;
    }
    createList();
    return;
  }
  UMMechanizmChange(event, option.ID);
};

const UMMechanizmChange = (event: InputEvent, id: number) => {
  activateMechanismAndDeactivateOthers(optionList.value, id);
  props.segment.MECHANISM = event.target!.checked ? parseInt(id) : null;

};

const activateMechanismAndDeactivateOthers = (data, targetId) => {
  const searchId = String(targetId);
  let targetFound = false;
  let otherActiveExists = false;

  for (const group of data) {
    for (const item of group.CONTANT) {
      if (item.ID === searchId) {
        targetFound = true;

        item.active = true;
      } else if (item.active === true) {
        otherActiveExists = true;
      }
    }
  }

  if (!targetFound) {
    return false;
  }

  if (otherActiveExists) {
    for (const group of data) {
      for (const item of group.CONTANT) {
        if (item.ID !== searchId && item.active === true) {
          item.active = false;
        }
      }
    }
  }

  return true;
};

// Состав опций зависит от размера модуля: у низкого УМ прячутся дно и опоры. 
const rebuildList = () => nextTick(() => {
  if (props.umMechanizm) return;

  createList();
});

onBeforeMount(() => {
  createList();
  eventBus.on("U:Model-resize", rebuildList);
});

watch(() => UM_STORE.totalHeight, rebuildList);
if (engine && !props.umMechanizm) {
  // Деление двери меняет высоты фасадов даже при неизменной высоте корпуса.
  watch(() => ecoFacadeRange(engine.UM_STORE.getUMGrid()), createList);
}

onBeforeUnmount(() => {
  eventBus.off("U:Model-resize", rebuildList);
});

</script>
<template>
  <div class="rails">
    <div class="rails__container" v-for="(item, key) in optionList" :key="item.NAME + key">
      <h3 class="rails__title">{{ item.NAME }}</h3>
      <div class="option__checkbox" v-for="(option, key) in item.CONTANT">
        <label class="control control-checkbox" v-if="option.visible">
          <input type="checkbox" :checked="option.active" @change="changeValue($event, option)"
            :disabled="option.disabled" />
          <span class="control_indicator"></span>
          <span class="text-lg text-gray-800 font-medium">{{
            option.NAME
          }}</span>
          <span class="text-lg text-gray-800 font-medium" v-if="option.cutSize">&emsp;{{ option.cutSize }} + {{
            option.cutSize }}</span>
        </label>
      </div>
    </div>
  </div>
</template>
<style lang="scss" scoped>
.rails {
  max-height: calc(100vh - 220px);
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: scroll;

  &__title {
    margin-right: 50px;
    font-size: 1.8rem;
    font-weight: 600;
  }

  &__container {
    padding-bottom: 0.5rem;
    border-bottom: 1px solid #ecebf1;
  }
}

.option {
  &-label {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
    border-radius: 15px;
    transition-property: background-color;
    transition-duration: 0.25s;
    transition-timing-function: ease;
    cursor: pointer;

    @media (hover: hover) {
      &:hover {
        .label__text {
          color: $black;
        }

        // background-color: $stroke;
      }
    }
  }

  &-small {
    flex: 46%;
    padding: 10px;
    border-radius: 15px;
    background-color: $bg;
  }

  &-standart {
    width: 100%;
    padding: 10px;
    border-radius: 15px;
    background-color: $bg;
  }

  &-standart {
    width: 100%;
    padding: 10px;
    border-radius: 15px;
    background-color: $bg;
  }
}
</style>
