<script setup lang="ts">
import Tooltip from '@/components/ui/tooltip/Tooltip.vue'

defineProps<{ active: boolean }>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <Tooltip content="Новогоднее настроение" position="left">
    <template #trigger>
      <button
        type="button"
        class="button__rounded new-year-toggle"
        aria-label="Новогодний режим"
        :aria-pressed="active"
        @click="$emit('toggle')"
      >
        <span aria-hidden="true">❄</span>
      </button>
    </template>
  </Tooltip>
</template>

<style scoped>
.new-year-toggle {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  font-size: 24px;
  line-height: 1;
}

.new-year-toggle[aria-pressed="true"] {
  color: #fff;
  border-color: #235d82;
  background-color: #235d82;
}
</style>
