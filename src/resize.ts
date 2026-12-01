import { editorInfoField, type MarkdownFileInfo } from 'obsidian';
import { EditorView, ViewPlugin } from '@codemirror/view';
import type CanvasExtras from './main';
import type { CanvasNode } from './canvas';
import { adjustPositionsRecursively } from './neighbors';

interface CanvasEditorInfo extends MarkdownFileInfo { node?: CanvasNode }
const widthContexts = new WeakMap<Document, CanvasRenderingContext2D>();
function editorWidthContext(view: EditorView) {
	const content = view.contentDOM;
	const doc = content.ownerDocument;
	let ctx = widthContexts.get(doc);
	if (!ctx) {
		ctx = doc.createElement("canvas").getContext("2d") ?? undefined;
		if (!ctx) throw new Error("Cannot measure text width");
		widthContexts.set(doc, ctx);
	}
	const line = content.querySelector(".cm-line") || content;
	const style = doc.defaultView!.getComputedStyle(line);
	ctx.font = style.fontStyle + " " + style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
	ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
	return ctx;
}
function resizeCard(node: CanvasNode, width: number, height: number, plugin: CanvasExtras) {
	if (width === node.width && height === node.height) return;
	adjustPositionsRecursively({movedNode: node, nodes: Array.from(node.canvas.nodes.values())}, {
		adjustedHeight: height - node.height, adjustedWidth: width - node.width
	});
	node.resize({width, height});
	plugin.debounceSaveCanvas(node.canvas);
}

export const updateNodeSize = (plugin: CanvasExtras) => {
	const editedViews = new WeakSet();
	return EditorView.updateListener.of((v) => {
		if (v.docChanged) {
			const editor = v.state.field(editorInfoField) as CanvasEditorInfo | undefined;
			if (editor?.node) {
				editedViews.add(v.view);
				const ctx = editorWidthContext(v.view);
				let width = 0;
				for (const line of v.state.doc.iterLines()) {
					const factor = getEmFactor(countLeadingHashtags(line));
					width = Math.max(width, ctx.measureText(line).width * factor + 40);
				}
				if (plugin.settings.editorScrollbar) {
					const scroller = v.view.scrollDOM;
					const style = scroller.ownerDocument.defaultView!.getComputedStyle(scroller);
					const borders = (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.borderRightWidth) || 0);
					width += Math.max(0, Math.round(scroller.offsetWidth - scroller.clientWidth - borders));
				}
				width = Math.min(Math.ceil(width), plugin.settings.maxWidth);
				resizeCard(editor.node, width, editor.node.height, plugin);
			}
		}
		if (!(v.docChanged || v.geometryChanged) || !editedViews.has(v.view)) return;
		const view = v.view;
		const info: CanvasEditorInfo | undefined = v.state.field(editorInfoField, false);
		const node = info?.node;
		if (!node) return;
		view.requestMeasure({
			key: editedViews,
			read() {
				const scroller = view.scrollDOM;
				const win = scroller.ownerDocument.defaultView;
				const inset = (pseudo: string) => parseFloat(win!.getComputedStyle(scroller, pseudo).minHeight) || 0;
				const frame = node.nodeEl?.querySelector<HTMLElement>(".canvas-node-container");
				const border = frame ? frame.offsetHeight - frame.clientHeight : 2;
				// Canvas paints a requested width asynchronously. Its editor reports a
				// geometry change once the new viewport is available for measurement.
				if (frame && frame.offsetWidth !== Math.round(node.width)) return 0;
				return Math.ceil(view.contentHeight + inset("::before") + inset("::after") + border);
			},
			write(height) {
				if (plugin.settings.autoFit && view.contentDOM.isConnected && height > 0)
					resizeCard(node, node.width, height, plugin);
			}
		});
	});
};
function getEmFactor(level: number) {
	return [1, 2, 1.8, 1.6, 1.4, 1.2, 1.1][level] ?? 1;
}
function countLeadingHashtags(input: string) {
	const match = input.trimStart().match(/#+ /);
	return match ? match[0].length - 1 : 0;
}
export function editorScrollbarExtensions(plugin: CanvasExtras) {
	const scroller = "& > .cm-scroller.canvas-alt-child-gutter";
	return [
		ViewPlugin.fromClass(class {
			constructor(readonly view: EditorView) {
				const info: CanvasEditorInfo | undefined = view.state.field(editorInfoField, false);
				const node = info?.node;
				if (node?.getData?.().type === "text") {
					plugin.cardScrollers.add(view.scrollDOM);
					view.scrollDOM.classList.add("canvas-help-text-card");
					view.scrollDOM.classList.toggle("canvas-alt-child-gutter", plugin.settings.editorScrollbar);
				}
			}
			destroy() {
				plugin.cardScrollers.delete(this.view.scrollDOM);
				this.view.scrollDOM.classList.remove("canvas-alt-child-gutter", "canvas-help-text-card");
			}
		}),
		EditorView.theme({
			["& > .canvas-help-text-card::before, & > .canvas-help-text-card::after"]: {
				minHeight: "var(--size-4-4, 16px) !important",
			},
			[scroller]: {scrollbarGutter: "stable", scrollbarWidth: "auto"},
			[scroller + "::-webkit-scrollbar"]: {display: "block !important", background: "transparent !important"},
			[[ "thumb", "track", "track-piece", "corner", "button" ]
				.map(part => scroller + "::-webkit-scrollbar-" + part).join(", ")]: {
				background: "transparent !important",
				borderColor: "transparent !important",
				boxShadow: "none !important",
			},
		}),
	];
}

export const resizeStyles = ".markdown-source-view.mod-inside-iframe > .cm-editor > .cm-scroller::-webkit-scrollbar {\n\tdisplay: none;\n}";
