import { type App, ItemView, Notice } from 'obsidian';
import { isCanvasView, type Canvas, type CanvasNode, type Card } from './canvas';

export const DIRECTIONS = {
	ArrowUp: { name: '上', from: 'top', to: 'bottom' },
	ArrowDown: { name: '下', from: 'bottom', to: 'top' },
	ArrowLeft: { name: '左', from: 'left', to: 'right' },
	ArrowRight: { name: '右', from: 'right', to: 'left' },
} as const;

export type Direction = keyof typeof DIRECTIONS;
export function isDirection(key: string): key is Direction { return Object.prototype.hasOwnProperty.call(DIRECTIONS, key); }

function position(parent: Card, width: number, height: number, direction: Direction, gap: number) {
	let x = parent.x + (parent.width - width) / 2;
	let y = parent.y + (parent.height - height) / 2;
	if (direction === 'ArrowUp') y = parent.y - height - gap;
	if (direction === 'ArrowDown') y = parent.y + parent.height + gap;
	if (direction === 'ArrowLeft') x = parent.x - width - gap;
	if (direction === 'ArrowRight') x = parent.x + parent.width + gap;
	return { x, y };
}

function avoidOverlap(node: Card, existing: Card[], direction: Direction, gap: number) {
	const horizontal = direction === 'ArrowLeft' || direction === 'ArrowRight';
	const axis = horizontal ? 'y' : 'x';
	const size = horizontal ? 'height' : 'width';
	const fixed = horizontal ? 'x' : 'y';
	const fixedSize = horizontal ? 'width' : 'height';
	const origin = node[axis];
	const obstacles = existing.filter(n => [n.x, n.y, n.width, n.height].every(Number.isFinite)
		&& n.width > 0 && n.height > 0
		&& node[fixed] < n[fixed] + n[fixedSize] && node[fixed] + node[fixedSize] > n[fixed]);
	if (!obstacles.some(n => origin < n[axis] + n[size] && origin + node[size] > n[axis])) return;
	// Only search the requested clockwise side, keeping creation distance fixed.
	const positive = direction === 'ArrowRight' || direction === 'ArrowUp';
	const intervals = obstacles.map(n => [n[axis] - node[size] - gap, n[axis] + n[size] + gap] as const);
	const candidates = [...new Set(intervals.map(bounds => bounds[positive ? 1 : 0]))]
		.filter(value => positive ? value >= origin : value <= origin)
		.sort((a, b) => positive ? a - b : b - a);
	const free = candidates.find(value => intervals.every(([min, max]) => value <= min || value >= max));
	if (free === undefined) throw new Error('Unable to find a non-overlapping node position');
	node[axis] = free;
}

export function selectionContext(app: App, doc?: Document) {
	const view = app.workspace.getActiveViewOfType(ItemView) ?? undefined;
	if (!isCanvasView(view)) return null;
	if (doc && view.containerEl?.ownerDocument !== doc) return null;
	const canvas = view.canvas;
	if (!canvas || canvas.readonly || canvas.selection?.size !== 1) return null;
	const parent = [...canvas.selection][0];
	if (!parent || canvas.nodes?.get(parent.id) !== parent || parent.isEditing) return null;
	if (![parent.x, parent.y, parent.width, parent.height].every(Number.isFinite) || parent.width <= 0 || parent.height <= 0) return null;
	return { canvas, parent };
}

export function createRelative({ canvas, parent }: {canvas: Canvas; parent: CanvasNode}, direction: Direction, gap: number) {
	if (!DIRECTIONS[direction]) return;
	if (!['getData', 'importData', 'pushHistory', 'requestSave', 'selectOnly'].every(key => typeof canvas[key as keyof Canvas] === 'function')) {
		new Notice('当前画布接口不兼容，无法创建子节点。');
		return;
	}
	const info = DIRECTIONS[direction];
	const id = () => {
		let value;
		do {
			value = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
		} while (canvas.nodes.has(value) || canvas.edges?.has(value));
		return value;
	};
	const nodeId = id();
	let edgeId = id();
	while (edgeId === nodeId) edgeId = id();
	const node = {
		id: nodeId, type: 'text', text: '',
		...position(parent, parent.width, parent.height, direction, gap),
		width: parent.width, height: parent.height,
	};
	const isParent = direction === 'ArrowLeft';
	const edge = { id: edgeId,
		fromNode: isParent ? nodeId : parent.id, fromSide: isParent ? info.to : info.from,
		fromEnd: 'none', toNode: isParent ? parent.id : nodeId,
		toSide: isParent ? info.from : info.to, toEnd: 'arrow' };
	try {
		// Extensions can treat importData as a complete document load. Include
		// both endpoints and existing data, including extension metadata.
		const current = canvas.getData();
		const relatedIds = new Set<string>();
		const addRelation = (from: string, to: string) => {
			if (isParent && to === parent.id) relatedIds.add(from);
			if (!isParent && from === parent.id) relatedIds.add(to);
		};
		for (const link of current.edges) {
			if ((link.toEnd ?? 'arrow') === 'arrow') addRelation(link.fromNode, link.toNode);
			if (link.fromEnd === 'arrow') addRelation(link.toNode, link.fromNode);
		}
		relatedIds.delete(parent.id);
		avoidOverlap(node, current.nodes.filter(n => relatedIds.has(n.id)), direction, gap);
		const data = JSON.parse(JSON.stringify({ ...current,
			nodes: [...current.nodes, node], edges: [...current.edges, edge] })) as ReturnType<Canvas["getData"]>;
		canvas.requestPushHistory?.run?.();
		canvas.importData(data, false);
		const created = canvas.nodes.get(nodeId);
		const connection = canvas.edges?.get(edgeId);
		if (!created || !connection) throw new Error('Canvas did not create both the child and its edge');
		connection.render?.();
		canvas.requestFrame?.();
		canvas.pushHistory(canvas.getData());
		canvas.requestSave(false);
		// Keep the user's parent selected: repeated directions create siblings,
		// and a later manual selection becomes the next command's parent.
		canvas.selectOnly(canvas.nodes.get(parent.id) || parent);
	} catch (error) {
		console.error('[Canvas Extras] Creation failed', error);
		new Notice('创建子节点未完成，请检查画布。详情见开发者控制台。');
	}
}
