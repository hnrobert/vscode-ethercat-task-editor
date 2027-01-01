<template>
  <div v-if="show" class="modal-overlay" @click.self="onCancel">
    <div class="modal-content">
      <h2>Select Task Type</h2>
      <p v-if="boardNotice" class="task-type-notice">{{ boardNotice }}</p>
      <div class="task-type-list">
        <button
          v-for="taskType in taskTypes"
          :key="taskType.id"
          class="task-type-item"
          :disabled="!isTaskTypeSupported(taskType.id)"
          :title="isTaskTypeSupported(taskType.id) ? undefined : 'Not enabled on this module'"
          @click="onSelect(taskType.id)"
        >
          <span class="task-type-label">{{ taskType.id }}</span>
          <span class="task-type-desc">{{ taskType.name }}</span>
        </button>
      </div>
      <div class="modal-actions">
        <button class="btn-secondary" @click="onCancel">Cancel</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue';
import { data, taskTypes } from '../composables/useVscode';

const props = defineProps<{
  show: boolean;
  sIndex: number;
  tIndex: number;
}>();

const emit = defineEmits<{
  confirm: [taskType: number];
  cancel: [];
}>();

// Module the task is added to; constrains the available task types
const slaveData = computed<Record<string, any> | undefined>(() => {
  const slave = data.value?.slaves?.[props.sIndex];
  if (!slave || typeof slave !== 'object') return undefined;
  return slave[Object.keys(slave)[0]];
});

const supportedTaskTypes = computed<number[] | undefined>(
  () => slaveData.value?._supportedTaskTypes,
);

const boardNotice = computed<string | undefined>(
  () => slaveData.value?._boardNotice,
);

function isTaskTypeSupported(taskType: number): boolean {
  return !supportedTaskTypes.value || supportedTaskTypes.value.includes(taskType);
}

function onSelect(taskType: number) {
  emit('confirm', taskType);
}

function onCancel() {
  emit('cancel');
}

// Handle ESC key
watch(() => props.show, (newShow) => {
  if (newShow) {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
        document.removeEventListener('keydown', handleEsc);
      }
    };
    document.addEventListener('keydown', handleEsc);
  }
});
</script>
