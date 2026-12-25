<script setup lang="ts">
// @ts-nocheck
import Modal from "@/components/ui/modals/Modal.vue";
import { computed, defineExpose, nextTick, onBeforeUnmount, ref } from "vue";
import { useEventBus } from "@/store/appliction/useEventBus.ts";
import { saveUMGrid } from "@/components/UMconstructor/utils/PixiMethods.ts";
import MainView from "@/components/UMconstructor/views/MainView.vue"
import WardrobeMainView from "@/components/UMconstructor/wardrobe/views/WardrobeMainView.vue"
import { useUMStorage } from "@/store/appStore/UniversalModule/useUMStorage.ts";
import { useToast } from "@/features/toaster/useToast.ts";
import UMLoader from "@/components/UMconstructor/UMLoader.vue";
import type { Application } from "@/Application/Core/Application";
import { getUMGridFromConfig, isWardrobeSystemProduct } from "@/components/UMconstructor/wardrobe/WardrobeSystem.ts";
import { createEditorNavigation, provideEditorNavigation } from "@/components/UMconstructor/editor-v2/navigation/editorNavigation.ts";
import { cloneUMData } from "@/components/UMconstructor/editor-v2/session/cloneUMData.ts";
import SaveUmPresetDialog from "@/components/umPresets/SaveUmPresetDialog.vue";
import { buildUmPresetData } from "@/components/umPresets/umPresetSnapshot";
import { captureUmPresetImage, captureUmPresetImageAsync } from "@/components/umPresets/umPresetImage";

type Props = {
  product: Record<any | any> | null;
  verdekConstructor: Application;
};
const props = defineProps<Props>();

const eventBus = useEventBus();
const UMstore = useUMStorage()
const toaster = useToast();

const universalModule2DConstructor = ref();
const universalModuleData = ref({});
const isUMModalOpen = ref(false);
const gridUMSaved = ref(false);
const savePresetDialog = ref();

// Гардеробная система (вариант "B", см. чат/SESSION_CONTEXT.md) — отдельное
// дерево Vue-компонентов (WardrobeMainView + внутри него), а не ветки внутри
// box-UM MainView.vue. Определяем по товару, а не по CONFIG.WARDROBEGRID —
// тот появляется только ПОСЛЕ createProductObject, а этот computed должен
// быть верным сразу, до первого рендера.
const isWardrobeProduct = computed(() => isWardrobeSystemProduct(props.product?.userData?.globalData));

// Уровни внутри окна (Гардеробная › Тумбочка N). Корень — сам редактор товара,
// вложенные уровни открывают его панели (openCabinetEditor).
const navigation = createEditorNavigation({ id: "root", title: "" });
provideEditorNavigation(navigation);

// Esc на вложенном уровне — шаг назад, на корне — закрытие окна.
const onEscape = () => {
  if (navigation.depth.value <= 1) return false;
  navigation.back();
  return true;
};

const selectUMData = (data) => {
  universalModuleData.value = data;
  UMstore.setUMData(data.PROPS.PROPS);
};

// Возвращает true, когда сетка действительно записана в товар: по этому
// признаку сохранение пресета решает, продолжать ли (saveGrid отдаёт false и
// тостит, если в сетке есть ошибки).
const saveUMData = ({ data, canvasHeight }) => {
  if (!props.product)
    return false;

  if (!props.product.userData)
    return false;

  let saveData = universalModule2DConstructor.value.saveGrid()

  if (!saveData)
    return false;

  // Глубокая копия: сохранённая сетка не должна делить объекты с редактируемой,
  // иначе правки после "Сохранить" без повторного сохранения попадали бы в конфиг.
  let tmp_result = saveUMGrid(cloneUMData(saveData))

  const { PROPS } = props.product.userData
  // Гардеробная система (временно, черновик) — пишем в тот же ключ, из
  // которого сетка была прочитана (CONFIG.WARDROBEGRID, не CONFIG.MODULEGRID
  // — см. WardrobeSystem.ts).
  const { key: umGridKey } = getUMGridFromConfig(PROPS.CONFIG)
  PROPS.CONFIG[umGridKey] = tmp_result;
  if (UMstore.plinthDraft) {
    PROPS.CONFIG.PLINTH_ACTIONS = cloneUMData(UMstore.plinthDraft)
  }
  UMstore.setUMCashGrid(tmp_result)
  saveConfigCash(PROPS, true)

  gridUMSaved.value = true;
  toaster.success('Модуль сохранен')
  nextTick(() => {
    // console.log(tmp_result, 'MODULEGRID')
    eventBus.emit("A:UM-update", UMstore.getUMCashGrid());
  });

  return true;
};

/**
 * Пресет из редактора. Снимок должен показывать правки, а 3D перестраивается
 * только по A:UM-update — поэтому кнопка сначала делает то же, что
 * "Сохранить" (пишет сетку в товар и шлёт событие), и лишь затем снимает
 * кадр. Побочный эффект осознанный: модуль в проекте обновляется, закрытие
 * окна его уже не откатит.
 */
const saveUMPreset = async () => {
  // Снимок ДО применения правок — запасной: если после пересборки кадр снять
  // не выйдет (модуль вне кадра), карточка останется хотя бы с этой картинкой.
  const fallbackImage = captureUmPresetImage(props.verdekConstructor, props.product);

  // false — сетка с ошибками (saveGrid уже показал их тостами): такой модуль в
  // пресеты не пускаем.
  if (!saveUMData({})) return;

  // A:UM-update уходит из nextTick внутри saveUMData; своя очередь встаёт
  // следом, так что к этому моменту 3D уже пересобран (updateUMModel
  // синхронный).
  await nextTick();

  const data = buildUmPresetData(props.verdekConstructor, props.product);

  if (!data) {
    toaster.error('Не удалось собрать пресет');
    return;
  }

  // Диалог открывается сразу, снимок подставится, когда догрузятся текстуры
  // пересобранной модели (иначе в карточку попадает голая геометрия).
  savePresetDialog.value?.open(
    data,
    captureUmPresetImageAsync(props.verdekConstructor, props.product)
      .then((image) => image ?? fallbackImage),
  );
};

const saveConfigCash = (PROPS, skipGrid = false) => {
  const { CONFIG } = PROPS
  const {
    BACKWALL,
    RIGHTSIDECOLOR,
    LEFTSIDECOLOR,
    HORIZONT,
    MODULE_COLOR,
    MANUAL_MODULE_COLOR,
    TSARGA,
    TOPFASADECOLOR,
    OPTIONS,
    EXPRESSIONS
  } = CONFIG

  // Гардеробная система (временно, черновик) — активная сетка может лежать
  // под CONFIG.WARDROBEGRID, не только CONFIG.MODULEGRID — см. WardrobeSystem.ts.
  const { grid: activeUMGrid } = getUMGridFromConfig(CONFIG)
  if (!skipGrid && activeUMGrid) {
    // Снимок для отката — глубокая копия: saveUMGrid копирует только sections/
    // cells/fasades/..., а wardrobeFilling, wardrobeProfiles и вложенные объекты
    // оставались общими с редактируемой сеткой, и закрытие без сохранения
    // "откатывало" к уже изменённым данным (тумбочка, её конфиг, профили).
    UMstore.setUMCashGrid(saveUMGrid(cloneUMData(activeUMGrid)))
  }

  let universalModuleConfigCash = {
    HORIZONT,
    MODULE_COLOR,
    MANUAL_MODULE_COLOR,
    EXPRESSIONS: { ...EXPRESSIONS }
  };

  if (BACKWALL)
    universalModuleConfigCash.BACKWALL = { ...CONFIG.BACKWALL };

  if (RIGHTSIDECOLOR)
    universalModuleConfigCash.RIGHTSIDECOLOR = { ...CONFIG.RIGHTSIDECOLOR };

  if (LEFTSIDECOLOR)
    universalModuleConfigCash.LEFTSIDECOLOR = { ...CONFIG.LEFTSIDECOLOR };

  if (TSARGA)
    universalModuleConfigCash.TSARGA = { ...CONFIG.TSARGA };

  if (TOPFASADECOLOR)
    universalModuleConfigCash.TOPFASADECOLOR = { ...CONFIG.TOPFASADECOLOR };

  if (OPTIONS?.length) {
    universalModuleConfigCash.OPTIONS = [...CONFIG.OPTIONS.map(opt => {
      return { ...opt }
    })];
  }

  UMstore.setUMCashConfig(universalModuleConfigCash)
}

const openUMRedactor = () => {
  const { PROPS } = props.product.userData
  UMstore.setUMData(PROPS)
  saveConfigCash(PROPS)
  navigation.reset()
  navigation.setRootTitle(PROPS.NAME)
  isUMModalOpen.value = true;
};

const closeUMRedactor = () => {
  if (!isUMModalOpen.value) return;

  if (!gridUMSaved.value) {
    // Гардеробная система (временно, черновик) — писать обратно нужно в тот
    // же ключ, из которого сетка была прочитана (см. WardrobeSystem.ts).
    const { key: umGridKey } = getUMGridFromConfig(props.product.userData.PROPS.CONFIG)
    props.product.userData.PROPS.CONFIG[umGridKey] = UMstore.getUMCashGrid();
    props.product.userData.PROPS.CONFIG = Object.assign(props.product.userData.PROPS.CONFIG, UMstore.getUMCashConfig());
  } else if (props.product.userData.PROPS.CONFIG.MODULEGRID && UMstore.getUMCashConfig().OPTIONS) {
    // После «Сохранить» редактор остаётся открыт. Отменяем последующие правки опций.
    props.product.userData.PROPS.CONFIG.OPTIONS = UMstore.getUMCashConfig().OPTIONS;
  }

  // Вложенные уровни закрываются без проверок: вместе с окном откатывается всё.
  navigation.reset()
  isUMModalOpen.value = false;
  gridUMSaved.value = false;

  UMstore.clearStorage()
};

onBeforeUnmount(() => {
  navigation.reset()
  universalModuleData.value = false;
  isUMModalOpen.value = false;
  gridUMSaved.value = false;

  UMstore.clearStorage()
})

defineExpose({
  selectUMData,
});
</script>

<template>
  <Modal v-if="universalModuleData && props.product" :container="`modal--tableTop`" handle-escape
    :before-escape="onEscape" @open-modal="openUMRedactor" @close-modal="closeUMRedactor">
    <template #modalBody="{ onModalClose }" class="modal--tableTop">
      <div class="um-modal-body-wrapper">
        <MainView v-if="isUMModalOpen && !isWardrobeProduct" ref="universalModule2DConstructor"
          :productData="universalModuleData.PROPS" :canvasHeight="universalModuleData.canvasHeight"
          :canvasWidth="universalModuleData.canvasWidth" :verdekConstructor="verdekConstructor"
          @close-modal="onModalClose">
          <template #save>
            <button class="no-select actions-btn actions-btn--footer" :disabled="UMstore.pendingOperations > 0"
              @click="saveUMData">
              Сохранить
            </button>
            <button class="no-select actions-btn actions-btn--footer" :disabled="UMstore.pendingOperations > 0"
              @click="saveUMPreset">
              В пресеты
            </button>
          </template>

          <template #close>
            <button @click="
              () => {
                onModalClose();
              }
            " class="no-select actions-btn actions-btn--footer">
              Закрыть
            </button>
          </template>
        </MainView>

        <WardrobeMainView v-if="isUMModalOpen && isWardrobeProduct" v-show="navigation.depth.value === 1"
          ref="universalModule2DConstructor" :active="navigation.depth.value === 1"
          :productData="universalModuleData.PROPS" :canvasHeight="universalModuleData.canvasHeight"
          :canvasWidth="universalModuleData.canvasWidth" :verdekConstructor="verdekConstructor"
          @close-modal="onModalClose">
          <template #save>
            <button class="no-select actions-btn actions-btn--footer" :disabled="UMstore.pendingOperations > 0"
              @click="saveUMData">
              Сохранить
            </button>
            <button class="no-select actions-btn actions-btn--footer" :disabled="UMstore.pendingOperations > 0"
              @click="saveUMPreset">
              В пресеты
            </button>
          </template>

          <template #close>
            <button @click="
              () => {
                onModalClose();
              }
            " class="no-select actions-btn actions-btn--footer">
              Закрыть
            </button>
          </template>
        </WardrobeMainView>

        <template v-if="isUMModalOpen">
          <component :is="level.component" v-for="level in navigation.nested.value"
            v-show="level.id === navigation.current.value.id" :key="level.id" v-bind="level.props"
            :level-id="level.id" />
        </template>

        <div v-if="UMstore.getLoad" class="um-modal-loader-overlay">
          <UMLoader />
        </div>

        <SaveUmPresetDialog ref="savePresetDialog" />
      </div>
    </template>
    <template #modalOpen="{ onModalOpen }">
      <button class="no-select cut-btn" @click="onModalOpen" title="Редактор УМ">
        <img class="cut-icon" src="/icons/cut.svg" alt="" />
      </button>
    </template>
  </Modal>
</template>

<style lang="scss">
.actions-btn--footer:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}

.um-modal-body-wrapper {
  display: flex;
  gap: 1rem;
  justify-content: center;
  position: relative;
  width: 100%;
  height: 100%;

  font-family: "Gill Sans", "Gill Sans MT", Calibri, "Trebuchet MS", sans-serif;
}

.um-modal-loader-overlay {
  position: absolute;
  // inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  // background: rgba(255, 255, 255, 0.4);
  pointer-events: all;
}

.modal {
  &--tableTop {
    border: none;
    max-height: var(--modal-large-height);
    max-width: var(--modal-large-width);
    display: none;
    border-radius: 8px;
    overflow: hidden;
  }
}

.no-select {
  -webkit-user-select: none;
  /* Safari */
  -ms-user-select: none;
  /* IE 10+ и Edge */
  user-select: none;
  /* Стандарт: Chrome, Firefox, Opera, Edge */
}

.cut {
  &-btn {
    width: 50px;
    height: 50px;
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 15px;
    background-color: #ecebf1;
    border: 2px solid #ffffff;
    border-radius: 360px;
    cursor: pointer;
    transition: 0.05s;
    pointer-events: auto;
    transform: translate(30px, -216px);
  }

  &-icon {
    width: 25px;
    height: 25px;

    svg {
      g {
        path {
          fill: black;
        }
      }
    }
  }
}
</style>
