// Canvas neighbor positioning adapted from Quorafind/Obsidian-Node-Auto-Resize.
import type { CanvasNode } from './canvas';
function isTouchingBottom(node1: CanvasNode, node2: CanvasNode) {
	const left1 = node1.x;
	const right1 = node1.x + node1.width;
	const bottom1 = node1.y + node1.height;
	const left2 = node2.x;
	const right2 = node2.x + node2.width;
	const top2 = node2.y;
	return Math.abs(bottom1 - top2) <= 20 && (left1 < right2 && right1 > left2);
}
function isTouchingRight(node1: CanvasNode, node2: CanvasNode) {
	const right1 = node1.x + node1.width;
	const top1 = node1.y;
	const bottom1 = node1.y + node1.height;
	const left2 = node2.x;
	const top2 = node2.y;
	const bottom2 = node2.y + node2.height;
	return Math.abs(right1 - left2) <= 20 && (top1 < bottom2 && bottom1 > top2);
}
export function adjustPositionsRecursively({
	movedNode,
	nodes
}: { movedNode: CanvasNode; nodes: CanvasNode[] }, {
	adjustedHeight,
	adjustedWidth
}: { adjustedWidth: number; adjustedHeight: number }) {
	const requestMoveQueue = [];
	for (const node of nodes) {
		const currentX = node.bbox.minX;
		const currentY = node.bbox.minY;
		if (node.label)
			continue;
		if (isTouchingBottom(movedNode, node) && adjustedHeight !== 0) {
			requestMoveQueue.push({
				node,
				moveTo: {
					x: currentX,
					y: currentY + adjustedHeight
				}
			});
			adjustPositionsRecursively({
				movedNode: node,
				nodes: nodes.filter((n) => n.id !== movedNode.id)
			}, {
				adjustedHeight,
				adjustedWidth: 0
			});
		} else if (isTouchingRight(movedNode, node) && adjustedWidth !== 0) {
			requestMoveQueue.push({
				node,
				moveTo: {
					x: currentX + adjustedWidth,
					y: currentY
				}
			});
			adjustPositionsRecursively({
				movedNode: node,
				nodes: nodes.filter((n) => n.id !== movedNode.id)
			}, {
				adjustedHeight: 0,
				adjustedWidth
			});
		}
	}
	requestMoveQueue.forEach(({ node, moveTo }) => {
		node.moveTo(moveTo);
	});
}
