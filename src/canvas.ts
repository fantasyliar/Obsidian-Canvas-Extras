import type { View } from 'obsidian';

export interface Point { x: number; y: number }
export interface Size { width: number; height: number }
export interface Card extends Point, Size { id: string }
export interface CanvasNode extends Card {
	canvas: Canvas;
	nodeEl?: HTMLElement;
	label?: string;
	isEditing?: boolean;
	bbox: { minX: number; minY: number };
	moveTo(point: Point): void;
	resize(size: Size): void;
	getData(): { type: string };
}
interface EdgeData {
	id: string;
	fromNode: string;
	toNode: string;
	fromEnd?: string;
	toEnd?: string;
}
interface CanvasData {
	nodes: Card[];
	edges: EdgeData[];
}
export interface Canvas {
	nodes: Map<string, CanvasNode>;
	edges: Map<string, { render?(): void }>;
	selection: Set<CanvasNode>;
	readonly: boolean;
	wrapperEl: HTMLElement;
	tZoom: number;
	zoomBy(delta: number, anchor: Point): void;
	domPosFromClient(point: Point): Point;
	getData(): CanvasData;
	importData(data: CanvasData, clear: boolean): void;
	requestPushHistory?: { run(): void };
	pushHistory(data: CanvasData): void;
	requestFrame?(): void;
	requestSave(immediate?: boolean): void;
	selectOnly(node: CanvasNode): void;
}
export interface CanvasView extends View { canvas: Canvas }
export function isCanvasView(view?: View): view is CanvasView {
	return view?.getViewType() === 'canvas';
}
export function eventElement(target: EventTarget | null): Element | null {
	return target && 'closest' in target ? target as Element : null;
}
export function isEditing(target: EventTarget | null) {
	return !!eventElement(target)?.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], .cm-editor, .modal-container');
}
