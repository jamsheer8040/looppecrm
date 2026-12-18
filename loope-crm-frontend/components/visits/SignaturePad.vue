<template>
  <div class="space-y-2" data-signature-pad>
    <div class="relative rounded-lg border border-crm-border bg-white touch-none">
      <canvas ref="canvas" class="w-full h-40 block rounded-lg cursor-crosshair" @pointerdown="start" @pointermove="draw" @pointerup="end" @pointerleave="end" @pointercancel="end" />
      <span v-if="empty" class="absolute inset-0 flex items-center justify-center text-sm text-crm-muted pointer-events-none">Customer signs here</span>
    </div>
    <button type="button" class="text-xs text-crm-accent hover:underline" @click="clear">Clear signature</button>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
const emit = defineEmits(['update:modelValue']);
defineProps({ modelValue: { type: String, default: '' } });
const canvas = ref(null); const empty = ref(true);
let ctx; let drawing = false;

function size() {
  const c = canvas.value; const ratio = window.devicePixelRatio || 1; const r = c.getBoundingClientRect();
  c.width = Math.round(r.width * ratio); c.height = Math.round(r.height * ratio);
  ctx = c.getContext('2d'); ctx.scale(ratio, ratio); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1c2c35';
  clear();
}
const point = e => { const r = canvas.value.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function start(e) { drawing = true; canvas.value.setPointerCapture?.(e.pointerId); ctx.beginPath(); ctx.moveTo(...point(e)); }
function draw(e) { if (!drawing) return; ctx.lineTo(...point(e)); ctx.stroke(); empty.value = false; }
function end() { if (!drawing) return; drawing = false; if (!empty.value) emit('update:modelValue', canvas.value.toDataURL('image/png')); }
function clear() { if (!ctx) return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.value.width, canvas.value.height); ctx.restore(); empty.value = true; emit('update:modelValue', ''); }
onMounted(() => { size(); window.addEventListener('resize', size); });
onBeforeUnmount(() => window.removeEventListener('resize', size));
</script>
