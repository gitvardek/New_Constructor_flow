<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Accordion from "@/components/ui/accordion/Accordion.vue";
import RangeSlider from "@/components/ui/rangeSlider/RangeSlider.vue";
import Toggle from "@vueform/toggle";
import type { TQuality } from "@/types/types";

const props = defineProps<{
  currentQuality: TQuality | null;
  quality: TQuality[] | null;
  shadows: boolean;
  refraction: boolean;
  ambientLight: number | string;
  pointLight: number | string;
  lightAzimuth: number;
  lightElevation: number;
  ambientOcclusion: boolean;
  softShadows: boolean;
  environmentRotation: number;
}>();

const emit = defineEmits<{
  (e: "change-quality", value: TQuality): void;
  (e: "update:shadows", value: boolean): void;
  (e: "update:refraction", value: boolean): void;
  (e: "update:ambientLight", value: number | string): void;
  (e: "update:pointLight", value: number | string): void;
  (e: "update:lightAzimuth", value: number): void;
  (e: "update:lightElevation", value: number): void;
  (e: "update:ambientOcclusion", value: boolean): void;
  (e: "update:softShadows", value: boolean): void;
  (e: "update:environmentRotation", value: number): void;
}>();

// Затенение в стыках считается по всему кадру, поэтому доступно только на высоком качестве
const isAmbientOcclusionAvailable = computed(() => props.currentQuality?.value === "hight");

const areShadowsAvailable = computed(() => props.currentQuality?.value !== "off");

// Мягкие тени доступны на среднем и высоком качестве
const isSoftShadowsAvailable = computed(() => {
  return props.currentQuality?.value !== "low" && props.currentQuality?.value !== "off"
});

const localShadows = ref<boolean>(props.shadows);
const localRefraction = computed({
  get: () => props.refraction,
  set: (value: boolean) => emit("update:refraction", value),
});
const localAmbient = ref<number | string>(props.ambientLight);
const localPoint = ref<number | string>(props.pointLight);
const localAzimuth = computed({
  get: () => props.lightAzimuth,
  set: (value: number) => emit("update:lightAzimuth", value),
});
const localElevation = computed({
  get: () => props.lightElevation,
  set: (value: number) => emit("update:lightElevation", value),
});
const localAmbientOcclusion = ref<boolean>(props.ambientOcclusion);
const localSoftShadows = ref<boolean>(props.softShadows);
const localEnvironmentRotation = computed({
  get: () => props.environmentRotation,
  set: (value: number) => emit("update:environmentRotation", value),
});

watch(() => props.shadows, (v) => (localShadows.value = v));
watch(localShadows, (v) => emit("update:shadows", v));

watch(() => props.ambientLight, (v) => (localAmbient.value = v));
watch(localAmbient, (v) => emit("update:ambientLight", v));

watch(() => props.pointLight, (v) => (localPoint.value = v));
watch(localPoint, (v) => emit("update:pointLight" as any, v));

watch(() => props.ambientOcclusion, (v) => (localAmbientOcclusion.value = v));
watch(localAmbientOcclusion, (v) => emit("update:ambientOcclusion", v));

watch(() => props.softShadows, (v) => (localSoftShadows.value = v));
watch(localSoftShadows, (v) => emit("update:softShadows", v));

// const emitPoint = (v: number | string) => emit("update:pointLight", v);
// watch(localPoint, (v) => emitPoint(v));
</script>

<template>
  <div class="visual">
    <h3 class="visual__title">Свет и тени</h3>

    <div class="visual__content">
      <div class="visual__top">
        <div class="visual__top--left">
          <Accordion :open="false">
            <template #title>
              <div class="label__container">
                <p class="label__text label__text--xs">Качество теней</p>
                <p class="label__text">{{ currentQuality?.lable }}</p>
              </div>
            </template>

            <template #params="{ onToggle }">
              <ul class="quality-list">
                <li class="label__text" v-for="(param, key) in quality" :key="key"
                  @click="() => { emit('change-quality', param); onToggle(); }">
                  {{ param.lable }}
                </li>
              </ul>
            </template>
          </Accordion>
        </div>

        <div class="visual__top--right visual__top--switch">
          <div class="switch__container">
            <h4 class="label__text">Тени</h4>
            <Toggle v-model="localShadows" :disabled="!areShadowsAvailable" />
          </div>

          <div class="switch__container">
            <h4 class="label__text">Отражение</h4>
            <Toggle v-model="localRefraction" />
          </div>

          <div class="switch__container">
            <h4 class="label__text">Затенение</h4>
            <Toggle v-model="localAmbientOcclusion" :disabled="!isAmbientOcclusionAvailable" />
          </div>

          <div class="switch__container">
            <h4 class="label__text">Мягкие тени</h4>
            <Toggle v-model="localSoftShadows" :disabled="!isSoftShadowsAvailable" />
          </div>
        </div>
      </div>

      <div class="visual__bottom">
        <div class="visual__bottom--left">
          <RangeSlider v-model="localAmbient" :min="0" :max="10" :step="0.01" :showValue="true">
            <template #title>
              <p class="label__text">Основное освещение</p>
            </template>
          </RangeSlider>
        </div>

        <div class="visual__bottom--right">
          <RangeSlider v-model="localPoint" :min="0" :max="10" :step="0.01" :showValue="true">
            <template #title>
              <p class="label__text">Направленное освещение</p>
            </template>
          </RangeSlider>
        </div>
      </div>

      <div class="visual__bottom">
        <div class="visual__bottom--left">
          <RangeSlider v-model="localAzimuth" :min="0" :max="360" :step="1" :showValue="true">
            <template #title>
              <p class="label__text">Поворот света</p>
            </template>
          </RangeSlider>
        </div>

        <div class="visual__bottom--right">
          <RangeSlider v-model="localElevation" :min="15" :max="85" :step="1" :showValue="true">
            <template #title>
              <p class="label__text">Высота света</p>
            </template>
          </RangeSlider>
        </div>
      </div>

      <div class="visual__bottom">
        <div class="visual__bottom--left">
          <RangeSlider v-model="localEnvironmentRotation" :min="0" :max="360" :step="1" :showValue="true"
            :disabled="!props.refraction">
            <template #title>
              <p class="label__text">Поворот отражения</p>
            </template>
          </RangeSlider>
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.visual {
  padding: 1rem;
  border: 1px solid $dark-grey;
  border-radius: 15px;
  background-color: $white ;
  font-size: 1.4rem;

  &__content {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  &__top,
  &__bottom {
    display: flex;
    gap: 16px;
  }

  &__top {
    width: 100%;
    flex-direction: column;

    &--left,
    &--right {
      display: flex;
      width: 100%;
      // max-width: calc(50% - 8px);
    }

    &--switch {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.75rem;
      // justify-items: center;
      align-items: end;
    }
  }

  &__bottom {

    &--left,
    &--right {
      display: flex;
      width: 100%;
    }
  }
}

.label__container {
  display: flex;
  flex-direction: column;
  pointer-events: none;
}

.label__text {
  font-size: 1.2rem;
  font-weight: 600;
  color: $strong-grey;
}

.quality-list {
  padding-top: 0.5rem;
  border-top: 1px solid $dark-grey;
}

.accordion {
  padding: 0.5rem 1rem;
}
</style>
