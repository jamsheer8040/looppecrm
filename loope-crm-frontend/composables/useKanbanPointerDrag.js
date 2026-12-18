// Pointer dragging also works in embedded browsers that do not carry native
// HTML drag payloads. The board stays unchanged until the server accepts a move.
export const useKanbanPointerDrag = (boardElement, moveLead) => {
  const drag = shallowRef(null);
  let pending = null;
  let frame = 0;
  let suppressUntil = 0;
  let sequence = 0;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const duration = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
  const targetAt = (x, y) => {
    const column = document.elementFromPoint(x, y)?.closest('[data-lead-drop-status]');
    return column && boardElement.value?.contains(column) ? column.dataset.leadDropStatus : null;
  };
  function animate() {
    if (!drag.value) return;
    const element = boardElement.value;
    if (element) {
      const bounds = element.getBoundingClientRect();
      const { x, y } = drag.value;
      if (y >= bounds.top && y <= bounds.bottom) {
        if (x < bounds.left + 45) element.scrollLeft -= 10;
        else if (x > bounds.right - 45) element.scrollLeft += 10;
      }
      drag.value = { ...drag.value, target: targetAt(x, y) };
    }
    frame = requestAnimationFrame(animate);
  }
  function start(event, lead) {
    if (event.button !== 0 || pending || drag.value) return;
    const handle = event.target.closest('[data-lead-drag-handle]');
    if (!handle && (event.pointerType === 'touch' || event.target.closest('button, a, input, select, textarea'))) return;
    const card = event.target.closest('[data-lead-card]');
    if (!card) return;
    const bounds = card.getBoundingClientRect();
    pending = { lead, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      width: bounds.width, height: bounds.height, originLeft: bounds.left, originTop: bounds.top,
      offsetX: event.clientX - bounds.left, offsetY: event.clientY - bounds.top };
    window.addEventListener('pointermove', pointerMove, { capture: true, passive: false });
    window.addEventListener('pointerup', pointerUp, true);
    window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('keydown', keydown, true);
    window.addEventListener('blur', cancel);
  }
  function pointerMove(event) {
    if (!pending || event.pointerId !== pending.pointerId) return;
    if (!drag.value && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < 6) return;
    event.preventDefault();
    if (!drag.value) {
      suppressUntil = Number.POSITIVE_INFINITY;
      document.documentElement.classList.add('lead-pointer-dragging');
      drag.value = { ...pending, phase: 'dragging', x: event.clientX, y: event.clientY, target: null };
      frame = requestAnimationFrame(animate);
    }
    drag.value = { ...drag.value, x: event.clientX, y: event.clientY,
      left: event.clientX - pending.offsetX, top: event.clientY - pending.offsetY,
      target: targetAt(event.clientX, event.clientY) };
  }
  function stopTracking() {
    cancelAnimationFrame(frame);
    document.documentElement.classList.remove('lead-pointer-dragging');
    window.removeEventListener('pointermove', pointerMove, true);
    window.removeEventListener('pointerup', pointerUp, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('keydown', keydown, true);
    window.removeEventListener('blur', cancel);
  }
  function cleanup() {
    sequence++;
    if (drag.value) suppressUntil = Date.now() + 400;
    pending = null; drag.value = null;
    stopTracking();
  }
  async function returnToOrigin(ticket) {
    if (!drag.value || ticket !== sequence) return;
    const origin = boardElement.value?.querySelector(`[data-lead-drag-origin="${drag.value.lead.id}"]`)?.getBoundingClientRect();
    drag.value = { ...drag.value, phase: 'returning', target: null,
      left: origin?.left ?? drag.value.originLeft, top: origin?.top ?? drag.value.originTop };
    await pause(duration());
  }
  async function pointerUp(event) {
    if (!pending || pending.pointerId !== event.pointerId) return;
    const current = drag.value;
    const target = current && targetAt(event.clientX, event.clientY);
    if (current) { event.preventDefault(); event.stopPropagation(); }
    stopTracking(); pending = null;
    if (!current) { cleanup(); return; }
    const ticket = ++sequence;
    const conditional = ['FOLLOW_UP', 'LOST', 'ARCHIVED'].includes(target);
    if (!target || target === current.lead.status || conditional) {
      await returnToOrigin(ticket);
      if (ticket !== sequence) return;
      cleanup();
      if (conditional && target !== current.lead.status) moveLead(current.lead, target);
      return;
    }
    await nextTick();
    if (ticket !== sequence) return;
    const slot = boardElement.value?.querySelector(`[data-lead-drop-placeholder="${target}"]`)?.getBoundingClientRect();
    drag.value = { ...drag.value, phase: 'settling', target,
      left: slot?.left ?? drag.value.left, top: slot?.top ?? drag.value.top,
      width: slot?.width ?? drag.value.width };
    // The full card lands in the same space reserved by its preview. The server
    // action runs during that motion; failures animate back to the original slot.
    const [saved] = await Promise.all([Promise.resolve().then(() => moveLead(current.lead, target)).catch(() => false), pause(duration())]);
    if (ticket !== sequence) return;
    if (!saved) await returnToOrigin(ticket);
    if (ticket === sequence) cleanup();
  }
  async function cancel() {
    stopTracking(); pending = null;
    const ticket = ++sequence;
    if (drag.value) await returnToOrigin(ticket);
    if (ticket === sequence) cleanup();
  }
  function keydown(event) { if (event.key === 'Escape') { event.preventDefault(); cancel(); } }
  onBeforeUnmount(cleanup);
  return { drag, start, cancel, suppressClick: () => Date.now() < suppressUntil };
};
