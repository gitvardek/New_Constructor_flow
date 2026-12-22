<script setup lang="ts">
import { _URL } from "@/types/constants";
import type { TPackageItem } from "@/types/types";

defineProps<{
  items: TPackageItem[];
  selectedId?: number | null;
}>();
defineEmits<{ select: [item: TPackageItem] }>();
</script>

<template>
  <div class="material-config__wrapper">
    <ul class="material-config_list__details_content">
      <li v-for="item in items" :key="item.ID" class="material-config_item"
        :class="{ active: selectedId === item.ID }">
        <button type="button" :aria-pressed="selectedId === item.ID" @click="$emit('select', item)">
          <img class="material-config_item__img" :src="_URL + item.PREVIEW_PICTURE" alt="" />
          {{ item.NAME }}
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
.active { background-color: $strong-grey; }
.material-config_list__details_content { overflow-y: auto; }
button {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  text-align: left;
  background: transparent;
  border: 0;
  cursor: pointer;
  font: inherit;
  overflow-wrap: anywhere;
  width: 100%;
}
</style>
