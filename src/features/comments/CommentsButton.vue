<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Tooltip from '@/components/ui/tooltip/Tooltip.vue'
import { useProjectStore } from '@/features/quickActions/project/store/useProjectStore'
import CommentsPanel from './CommentsPanel.vue'

const project = useProjectStore()
/** ID элемента Битрикса хранится отдельно от внутреннего ID сцены */
const projectId = computed(() => Number(project.currentProjectId))
const available = computed(() => Number.isSafeInteger(projectId.value) && projectId.value > 0)
const open = ref(false)
watch(projectId, () => { open.value = false })
</script>

<template>
  <Tooltip :content="available ? 'Комментарии' : 'Сначала сохраните проект'" position="left">
    <template #trigger>
      <button type="button" class="button__rounded comments-button" aria-label="Комментарии"
        :aria-expanded="open" :disabled="!available" @click="open = !open">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2Z M7 9h10 M7 13h6" />
        </svg>
      </button>
    </template>
  </Tooltip>
  <Teleport to="body">
    <CommentsPanel v-if="open && available" :project-id="projectId" @close="open = false" />
  </Teleport>
</template>

<style lang="scss" scoped>
.comments-button {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;

  &:disabled {
    opacity: .45;
    pointer-events: none;
  }

  &[aria-expanded="true"] {
    background: #235d82;
    color: white;
  }
}
</style>
