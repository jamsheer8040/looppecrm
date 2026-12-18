<template>
  <div class="card overflow-hidden flex flex-col min-h-[340px] max-h-[calc(100vh-220px)] border border-crm-border rounded-xl">
    <div class="overflow-x-auto overflow-y-auto w-full flex-1 min-h-[320px] scrollbar-thin pb-16">
      <table class="min-w-full relative">
        <thead :class="{ 'sticky z-20 top-0 bg-white shadow-sm': stickyHeaders }">
          <slot name="thead">
            <tr>
              <th v-for="col in columns" :key="col.key" :class="col.class">
                {{ col.label }}
              </th>
            </tr>
          </slot>
        </thead>
        <tbody>
          <!-- Loading State -->
          <template v-if="loading">
            <tr v-for="i in 5" :key="i">
              <td v-for="col in columns" :key="col.key">
                <UiSkeleton height="16px" :width="i % 2 === 0 ? '70%' : '90%'" />
              </td>
            </tr>
          </template>

          <!-- Empty State -->
          <template v-else-if="!items || items.length === 0">
            <tr>
              <td :colspan="columns.length" class="py-12">
                <UiEmptyState variant="search" />
              </td>
            </tr>
          </template>

          <!-- Content -->
          <template v-else>
            <template v-for="(item, index) in items" :key="item.id || index">
              <slot name="row" :item="item" :index="index">
                <tr 
                  @click="$emit('row-click', item)"
                  :class="[
                    clickable ? 'cursor-pointer hover:bg-crm-raised/30 transition-colors' : '',
                    'border-b border-crm-border last:border-0'
                  ]"
                >
                  <td v-for="col in columns" :key="col.key" class="py-4 px-5">
                    <slot :name="'cell-' + col.key" :item="item" :column="col">
                      <span class="text-sm">{{ item[col.key] }}</span>
                    </slot>
                  </td>
                </tr>
              </slot>
            </template>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  columns: {
    type: Array,
    default: () => [] // { label, key }
  },
  items: {
    type: Array,
    default: () => []
  },
  loading: Boolean,
  clickable: Boolean,
  stickyHeaders: Boolean
});

defineEmits(['row-click']);
</script>
