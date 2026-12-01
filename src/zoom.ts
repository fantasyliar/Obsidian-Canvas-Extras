import type CanvasExtras from './main';
import { type Canvas, type Point, isCanvasView, eventElement, isEditing } from './canvas';
export function attachZoomGesture(plugin: CanvasExtras, doc: Document) {
	let drag: {canvas: Canvas; wrapper: HTMLElement; pointerId: number; lastY: number; anchor: Point} | null = null;
	const stop = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
	const finish = () => {
		const previous = drag;
		drag = null;
		if (previous?.wrapper.hasPointerCapture?.(previous.pointerId)) {
			previous.wrapper.releasePointerCapture(previous.pointerId);
		}
	};
	const findCanvas = (target: EventTarget | null): Canvas | null => {
		let found: Canvas | null = null;
		plugin.app.workspace.iterateAllLeaves(leaf => {
			const view = leaf.view;
			if (!isCanvasView(view)) return;
			const canvas = view.canvas;
			const wrapper = canvas?.wrapperEl;
			if (wrapper?.ownerDocument === doc && wrapper.contains(eventElement(target))) found = canvas;
		});
		return found;
	};
	plugin.registerDomEvent(doc, 'pointerdown', event => {
		if (drag || event.pointerType !== 'mouse' || event.button !== 1 || !event.ctrlKey
			|| event.altKey || event.metaKey || event.shiftKey || isEditing(event.target)) return;
		if (eventElement(event.target)?.closest('button, a, .canvas-controls, .canvas-menu, .canvas-card-menu')) return;
		const canvas = findCanvas(event.target);
		if (!canvas || typeof canvas.zoomBy !== 'function' || typeof canvas.domPosFromClient !== 'function'
			|| !Number.isFinite(canvas.tZoom)) return;
		const anchor = canvas.domPosFromClient({ x: event.clientX, y: event.clientY });
		if (!Number.isFinite(anchor?.x) || !Number.isFinite(anchor?.y)) return;
		stop(event);
		drag = { canvas, wrapper: canvas.wrapperEl, pointerId: event.pointerId,
			lastY: event.clientY, anchor };
		try { drag.wrapper.setPointerCapture?.(event.pointerId); } catch { /* document events remain available */ }
	}, true);
	plugin.registerDomEvent(doc, 'pointermove', event => {
		if (!drag || event.pointerId !== drag.pointerId) return;
		stop(event);
		if (!event.ctrlKey || !(event.buttons & 4) || drag.wrapper.isConnected === false) { finish(); return; }
		const delta = (drag.lastY - event.clientY) / 240 * plugin.settings.zoomSpeed;
		drag.lastY = event.clientY;
		const zoom = drag.canvas.tZoom;
		// Match the native Canvas range: 6.25% to 200%. Use native animation
		// and screen-relative anchoring; do not modify nodes or document data.
		const targetZoom = Math.max(-4, Math.min(1, zoom + delta));
		if (targetZoom !== zoom) drag.canvas.zoomBy(targetZoom - zoom, drag.anchor);
	}, true);
	for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
		plugin.registerDomEvent(doc, type, event => {
			if (!drag || event.pointerId !== drag.pointerId) return;
			stop(event);
			finish();
		}, true);
	}
	plugin.registerDomEvent(doc, 'keyup', event => {
		if (drag && event.key === 'Control') finish();
	}, true);
	plugin.registerDomEvent(doc, 'auxclick', event => {
		if (event.button === 1 && event.ctrlKey && findCanvas(event.target) && !isEditing(event.target)) stop(event);
	}, true);
	if (doc.defaultView) plugin.registerDomEvent(doc.defaultView, 'blur', finish);
	plugin.register(finish);
}
