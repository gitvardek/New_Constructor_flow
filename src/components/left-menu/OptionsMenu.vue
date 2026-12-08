<script setup lang="ts">
//@ts-nocheck

import {
  computed,
  ref,
  onMounted,
  onUnmounted,
  toRaw,
  onBeforeMount,
} from "vue";

import type { IProductFull } from "@/types/types.ts";

import { useAppData } from "@/store/appliction/useAppData";
import { useMenuStore } from "@/store/appStore/useMenuStore";
import { useModelStore } from "@/store/appStore/useModelStore";
import { useModelState } from "@/store/appliction/useModelState";
import { usePopupStore } from "@/store/appStore/popUpsStore";
import { useEventBus } from "@/store/appliction/useEventBus";
import { useCustomiserStore } from "@/store/appStore/useCustomiserStore";
import { useTransformController } from "../ui/transformController/useTransformController";
import { useSceneState } from "@/store/appliction/useSceneState";
import { useProjectStore } from "@/features/quickActions/project/store/useProjectStore.ts";

import PopUpOptionsMenu from "@/components/left-menu/option/PopUpOptionsMenu.vue";
import RoomOptionsMenu from "@/components/left-menu/option/RoomOptionsMenu.vue";
import S2DAppartSVG from "@/components/ui/svg/left-menu/S2DAppartSVG.vue";
import MainButton from "../ui/buttons/MainButton.vue";
import DirectionControl from "../ui/direction/DirectionControl.vue";

import MainSelect from "@/components/ui/selects/MainSelect.vue";
import CatalogSVG from "../ui/svg/CatalogSVG.vue";
import Accordion from "../ui/accordion/Accordion.vue";

const eventBus = useEventBus();
const store = useModelStore();
const modelState = useModelState();
const sceneState = useSceneState();

const menuStore = useMenuStore();
const customiserStore = useCustomiserStore();
const popupStore = usePopupStore();
const projectStore = useProjectStore()

const {
  getTransformControlsValue,
  setTransformControlsValue,
  getTransformControlSnapAngles,
  setControlSnapAngle,
  getControlSnapAngle,
  getTransformControlsName,
  setTransformControlsName,
} = useTransformController();

const catalogSectionsType = ref(null);
const catalogSections = ref(null);
const { _PRODUCTS } = modelState;

const selectedSectionType = ref<string>("standart");
const cameraBtn = ref<InstanceType<typeof MainButton>[]>([]);
const roomOptionsRef = ref<HTMLElement | null>(null);
const productSerch = ref(null);
const filteredProductList = ref<any[]>([]);
const filteredCatalogSections = ref(null);
const filteredSearchData = ref<IProductFull[]>([]);

const selectCatalog = (value: string) => {
  selectedSectionType.value = value;

  filterCatalog(value);
};

const onDragStart = (modelId: string) => {
  store.selectModel(modelId);
};

const closeAllMenus = () => {
  menuStore.closeAllMenus();
  disableTransformMode();
};

const showTechMenu = (id: string, products: []) => {
  clearSearch();
  disableTransformMode();
  menuStore.openMenu("tech", id, products);
  customiserStore.hideCustomiserPopup();
};

const disableTransformMode = () => {
  eventBus.emit("A:GlobalTransformMode_Off");
  setTransformControlsValue(false);
};

// Новое меню
const showRoomParMenu = () => {
  // customiserStore.hideCustomiserPopup();
  menuStore.openMenu("roomPar");
  // eventBus.emit("A:TransformMode_Off");
  // modelState.setTransformControlsValue(false);
  disableTransformMode();
  eventBus.emit("A:ClearSelected", { object: null });
};

const changeCameraPos = (value: number) => {
  eventBus.emit("A:ChangeCameraPos", value);
};

const openPopup = (popupName: keyof typeof popupStore.popups) => {
  disableTransformMode();
  popupStore.openPopup(popupName);
};

const filterCatalog = (type) => {
  const prepare = Object.values(catalogSections.value)
    .filter((item) => {
      return item.TYPE === type && item.PRODUCTS;
    })
    .sort((a, b) => a.SORT - b.SORT);

  filteredCatalogSections.value = prepare
  return prepare
};

let debounceTimeout: ReturnType<typeof setTimeout> | null = null;

const onSearchChange = (e: Event) => {
  const query = e.target.value.trim();

  if (!query || filteredSearchData.value.length === 0) {
    filteredProductList.value = [];
    return;
  }

  if (menuStore.openMenus.length === 0) {
    menuStore.openMenu("tech");
    customiserStore.hideCustomiserPopup();
  }

  const words = query.toLowerCase().split(/\s+/);
  // const filteredData = Object.values(_PRODUCTS).filter((prod) => {
  //   const name = prod.NAME.toLowerCase();
  //   return words.every((word) => name.includes(word));
  // })

  const filteredData = filteredSearchData.value.filter((prod) => {
    const name = prod.NAME.toLowerCase();
    return words.every((word) => name.includes(word));
  })
  filteredProductList.value = filteredData;

};

const createSearchData = (data): IProductFull[] => {
  const sections = Object.values(data)
    .filter((section) => section.PRODUCTS && section.TYPE)
    .sort((a, b) => a.SORT - b.SORT);
  const productsById = new Map<IProductFull["ID"], IProductFull>();

  for (const productId of sections.flatMap((section) => section.PRODUCTS)) {
    const product = _PRODUCTS[productId];
    if (product) {
      productsById.set(product.ID, product);
    }
  }

  return [...productsById.values()];
};

const clearSearch = () => {
  filteredProductList.value = [];
  productSerch.value.value = null;
};

onBeforeMount(() => {
  const app = useAppData().getAppData;
  const catalog = app?.CATALOG;

  if (!catalog?.SECTIONS_TYPE || !catalog?.SECTIONS) {
    catalogSectionsType.value = {};
    catalogSections.value = {};
    filteredCatalogSections.value = [];
    return;
  }

  const prepare = JSON.parse(JSON.stringify(catalog.SECTIONS_TYPE));

  catalogSectionsType.value = prepare;
  catalogSections.value = catalog.SECTIONS;

  const filteredSections = filterCatalog(selectedSectionType.value);
  filteredCatalogSections.value = filteredSections
  filteredSearchData.value = createSearchData(catalogSections.value)

});

onMounted(() => {
  eventBus.on("A:Selected", () => {
    // menuStore.closeAllMenus();
    menuStore.closeMenu("roomPar");
  });
});

onUnmounted(() => {
  closeAllMenus();
});
</script>

<template>
  <section class="options">
    <div class="options__container">
      <div class="options-design">

        <div class="options-header">
          <h1 class="options__title">Проект</h1>
          <div class="options-header__items">
            <div class="options-header__item">
              <h3>Наименование:</h3>
              <p class="goods-item__title">"{{ sceneState.getCurrentProjectParams.project_name
              }}"</p>
            </div>
            <div class="options-header__item">
              <h3>ID:</h3>
              <p class="goods-item__title">{{ projectStore.getProjectId() }}</p>
            </div>
          </div>
        </div>

        <h1 class="options__title">Проектирование</h1>
        <div class="goods">
          <!-- <div class="goods-item">
            <S2DAppartSVG class="goods-item__image" />
            <p class="goods-item__title">2D квартира</p>
            <div class="radial-sphere"></div>
          </div> -->

          <div class="goods-item" :class="{ active: menuStore.openMenus == 'roomPar' }" @click="showRoomParMenu">
            <!-- <S2DAppartSVG class="goods-item__image" /> -->
            <p class="goods-item__title">Параметры помещения</p>
            <!-- <div class="radial-sphere"></div> -->
          </div>
        </div>
      </div>

      <div class="options-design options-design--list">
        <h1 class="options__title">Товары</h1>

        <div class="goods-items" @click="openPopup('catalog')">
          <CatalogSVG class="goods-items__image" />
          <p class="goods-items__title">Общий каталог</p>
          <div class="radial-sphere"></div>
        </div>

        <div class="goods-items" @click="openPopup('presets')">
          <CatalogSVG class="goods-items__image" />
          <p class="goods-items__title">Пресеты</p>
          <div class="radial-sphere"></div>
        </div>

        <input ref="productSerch" class="search" type="text" placeholder="Поиск" @input="onSearchChange" />
        <!-- <MainSelect
          v-model="selectedSectionType"
          :options="catalogSectionsType"
          @change="closeAllMenus"
        /> -->
        <Accordion>
          <template #title>
            <p class="list__title">
              {{ catalogSectionsType[selectedSectionType] }}
            </p>
          </template>
          <template #params="{ onToggle }">
            <ul class="list__details_content">
              <li v-for="(section, key) in catalogSectionsType" :key="key">
                <div class="list__item" @click="
                  () => {
                    selectCatalog(key);
                    onToggle();
                  }
                ">
                  <p class="list__name">{{ catalogSectionsType[key] }}</p>
                </div>
              </li>
            </ul>
          </template>
        </Accordion>

        <div class="goods">
          <div v-for="(item, index) in filteredCatalogSections" :key="index" class="goods-item" :class="{
            active:
              menuStore.openMenus == 'tech' &&
              item.ID === menuStore.menuContentsByID,
          }" @click="showTechMenu(item.ID, item.PRODUCTS)">
            <!-- <S2DAppartSVG class="goods-item__image" /> -->
            <p class="goods-item__title">{{ item.NAME }}</p>
            <!-- <div class="radial-sphere"></div> -->
          </div>
        </div>
      </div>
    </div>
    <transition name="slide--left">
      <PopUpOptionsMenu :filteredData="filteredProductList" v-if="menuStore.openMenus == 'tech'"
        @close-menu="clearSearch" />
    </transition>
    <transition name="slide--left">
      <RoomOptionsMenu v-if="menuStore.openMenus == 'roomPar'" ref="roomOptionsRef" />
    </transition>
  </section>
</template>

<style lang="scss" scoped>
.options {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 29rem;
  height: 100%;
  border-right: 1px solid $light-stroke;
  background-color: $bg;
  // transform-style: preserve-3d;
  z-index: 1;

  &-header {
    display: flex;
    flex-direction: column;
    margin-bottom: 1rem;

    &__items {
      padding: 0 1.5rem;
    }

    &__item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
  }

  &-design {
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 5px;

    &--list {
      height: 100vh;
      /* или height: calc(100vh - высота_хедера) */
      overflow: hidden;
    }
  }

  &__title {
    margin-bottom: 10px;
  }

  &-group {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &-item {
    height: 50px;
    position: relative;
    display: flex;
    align-items: center;
    gap: 25px;
    cursor: pointer;
    padding: 0 15px;

    &__title {
      z-index: 5;
      transition: 0.15s;
    }

    &__image {
      z-index: 5;
    }

    &.active {
      .options-item__title {
        color: $white;
      }

      .radial-sphere {
        max-width: 300px;
        background: $red;
      }
    }
  }

  &__container {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px;
    position: relative;
    background: $bg;
    transform-style: preserve-3d;
    overflow: hidden;

    .room {
      display: flex;
      gap: 15px;
      position: absolute;
      top: 15px;
      left: 320px;
      // transform: translateZ(-10px);
      // transition: 0.5s ease-in-out;

      .room-popup {
        width: 570px;
        display: flex;
        flex-direction: column;
        gap: 15px;
        position: relative;
        padding: 15px;
        background: $white;
        box-shadow: 0px 0px 10px 0px #3030301a;
        z-index: 1;
        border-radius: 15px;


        &__container {
          display: flex;
          flex-direction: column;
          gap: 15px;
          font-size: 1.4rem;

          .room-select {
            display: flex;
            align-items: center;
            gap: 5px;
            padding: 10px 0;
            border-top: 1px solid $stroke;
            border-bottom: 1px solid $stroke;
          }

          .room-options {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;

            .option-small {
              flex: 46%;
              padding: 10px;
              border-radius: 15px;
              background-color: $bg;

              .option-label {
                display: flex;
                align-items: center;
                gap: 10px;
                margin-bottom: 10px;

                .label__image {
                  display: flex;
                }

                .label__text {
                  font-size: 1.4rem;
                  font-weight: 600;
                  color: $strong-grey;
                }
              }

              .option__checkbox {
                display: flex;
                align-items: center;
                gap: 10px;
              }
            }

            .option-standart {
              width: 100%;
              padding: 10px;
              border-radius: 15px;
              background-color: $bg;

              .select-group {
                display: flex;
                align-items: center;
                justify-content: space-between;

                .option-label {
                  width: 100%;
                  max-width: 262.5px;
                  display: flex;
                  align-items: center;
                  gap: 10px;
                  margin-bottom: 10px;

                  .label__image {
                    display: flex;
                  }

                  .label__text {
                    font-size: 1.4rem;
                    font-weight: 600;
                    color: $strong-grey;
                  }
                }
              }

              .option__checkbox {
                display: flex;
                align-items: center;
                gap: 10px;
              }
            }
          }
        }

        &.active {
          left: 330px;
        }
      }

      .color-select {
        width: 373px;
        display: flex;
        flex-direction: column;
        gap: 15px;
        padding: 15px;
        background: $white;
        box-shadow: 0px 0px 10px 0px #3030301a;
        z-index: 1;
        border-radius: 15px;
        transition: 0.5s ease-in-out;
        font-size: 1.4rem;

        .menu__close {
          position: absolute;
          right: 15px;
          top: 15px;
          cursor: pointer;
        }

        &__container {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;

          .color-item {
            width: 100%;
            display: flex;
            align-items: center;
            padding: 10px;
            background-color: $bg;
            border-radius: 15px;
            gap: 10px;

            &__title {
              font-size: 1.4rem;
              font-weight: 500;
            }
          }
        }
      }

      &.active {
        left: 330px;
      }
    }
  }
}

.goods {
  display: flex;
  flex-direction: column;
  flex: 1;
  /* занимает всё оставшееся место */
  gap: 0.3rem;
  overflow-y: auto;
  min-height: 0;

  &-items {
    min-height: 48px;
    position: relative;
    display: flex;
    align-items: center;
    gap: 25px;
    padding: 0 15px;
    cursor: pointer;
    transition: 0.15s ease-in-out;

    &__title {
      font-size: 1.4rem;
      z-index: 5;
      transition: 0.15s;
    }

    &__image {
      z-index: 5;
    }

    &.active {
      .goods-item__title {

        color: $white;
      }

      .radial-sphere {
        max-width: 300px;
        background: $red;
      }
    }
  }

  &-item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 25px;
    padding: 1rem 1.5rem;
    cursor: pointer;
    transition: 0.25s ease;
    background-color: $bg;
    border-radius: 4rem;

    @media (hover: hover) {
      &:hover {
        background-color: $red;
        color: $white;
      }
    }

    &.active {
      background-color: $red;

      .goods-item__title {
        color: $white;
      }
    }

    &__title {
      max-width: 245px;
      overflow-wrap: break-word;
      font-size: 1.4rem;
      z-index: 5;
      transition: 0.15s;
    }

    &__image {
      z-index: 5;
    }
  }
}

.list {
  &__item {
    color: $black;
    cursor: pointer;

    transition-property: color;
    transition-duration: 0.2s;
    transition-timing-function: ease;

    @media (hover: hover) {
      &:hover {
        color: $dark-grey;
      }
    }
  }
}

.radial-sphere {
  width: 100%;
  min-width: 50px;
  max-width: 50px;
  height: 100%;
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 360px;
  background: $stroke;
  z-index: 1;
  transition: 0.15s;
}

.accordion {
  padding: 1rem 1.5rem;
}

.search {
  background-color: $light-stroke;
}
</style>
