import { Plugin, Scope, debounce, type View } from 'obsidian';
import type { Extension } from '@codemirror/state';
import { type Canvas, isCanvasView, isEditing } from './canvas';
import { createRelative, DIRECTIONS, type Direction, isDirection, selectionContext } from './nodes';
import { readSettings, ExtrasSettingsTab, type ExtrasSettings } from './settings';
import { editorScrollbarExtensions, updateNodeSize, resizeStyles } from './resize';
import { attachZoomGesture } from './zoom';

export default class CanvasExtras extends Plugin {
	settings!: ExtrasSettings;
	private documents = new WeakSet<Document>();
	private scopedViews = new WeakSet<View>();
	private resizeStyleElements = new Set<HTMLStyleElement>();
	readonly resizeExtensions: Extension[] = [];
	readonly cardScrollers = new Set<HTMLElement>();
	readonly debounceSaveCanvas = debounce((canvas: Canvas) => canvas.requestSave(), 200);
	async onload() {
		this.settings = readSettings(await this.loadData() as Partial<ExtrasSettings> | null);
		this.registerEditorExtension(editorScrollbarExtensions(this));
		this.registerEditorExtension(this.resizeExtensions);
		this.configureAutoFit();
		this.addSettingTab(new ExtrasSettingsTab(this.app, this));
		for (const [direction, info] of Object.entries(DIRECTIONS) as [Direction, typeof DIRECTIONS[Direction]][]) {
			this.addCommand({
				id: `create-child-${info.from}`,
				name: `向${info.name}创建${direction === 'ArrowLeft' ? '父' : '子'}节点`,
				checkCallback: checking => {
					const context = this.context();
					if (!context) return false;
					if (!checking) this.createChild(context, direction);
					return true;
				},
			});
		}
		const attach = () => {
			this.attachDocument(document);
			this.app.workspace.iterateAllLeaves(leaf => {
				this.attachCanvasScope(leaf.view);
				const doc = leaf.view?.containerEl?.ownerDocument;
				if (doc) this.attachDocument(doc);
			});
		};
		this.app.workspace.onLayoutReady(attach);
		this.registerEvent(this.app.workspace.on('layout-change', attach));
		this.registerEvent(this.app.workspace.on('active-leaf-change', attach));
		this.registerEvent(this.app.workspace.on('window-open', (_workspaceWindow, win) => {
			if (win?.document) this.attachDocument(win.document);
		}));
	}

	attachCanvasScope(view: View) {
		if (!isCanvasView(view) || this.scopedViews.has(view)) return;
		const previous = view.scope;
		const scope = new Scope(previous || this.app.scope);
		// Obsidian dispatches keymap scopes during WINDOW capture, before document
		// listeners. A Canvas-local scope runs before navigation/other commands.
		scope.register(null, null, event => {
			if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || !isDirection(event.key)) return;
			if (isEditing(event.target)) return;
			const context = this.context(view.containerEl?.ownerDocument);
			if (!context || context.canvas !== view.canvas) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			if (!event.repeat) this.createChild(context, event.key);
			return false;
		});
		view.scope = scope;
		this.scopedViews.add(view);
		this.register(() => { if (view.scope === scope) view.scope = previous; });
	}

	attachDocument(doc: Document) {
		if (this.documents.has(doc)) return;
		this.documents.add(doc);
		const style = doc.createElement('style');
		style.textContent = resizeStyles;
		doc.head.appendChild(style);
		style.disabled = !this.settings.autoFit;
		this.resizeStyleElements.add(style);
		const removeStyle = () => {
			style.remove();
			this.resizeStyleElements.delete(style);
		};
		this.register(removeStyle);
		if (doc.defaultView) this.registerDomEvent(doc.defaultView, 'unload', removeStyle);
		this.registerDomEvent(doc, 'keydown', event => {
			if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || !isDirection(event.key)) return;
			if (isEditing(event.target)) return;
			const context = this.context(doc);
			if (!context) return;
			// Capture before the app handles Alt+Left/Right as navigation.
			event.preventDefault();
			event.stopImmediatePropagation();
			if (!event.repeat) this.createChild(context, event.key);
		}, true);
		attachZoomGesture(this, doc);
	}

	configureAutoFit() {
		this.resizeExtensions.length = 0;
		if (this.settings.autoFit) {
			this.resizeExtensions.push(updateNodeSize(this));
		}
		for (const scroller of this.cardScrollers) {
			scroller.classList.toggle("canvas-alt-child-gutter", this.settings.editorScrollbar);
		}
		for (const style of this.resizeStyleElements) style.disabled = !this.settings.autoFit;
		this.app.workspace.updateOptions();
	}

	context(doc?: Document) { return selectionContext(this.app, doc); }
	createChild(context: NonNullable<ReturnType<typeof selectionContext>>, direction: Direction) {
		createRelative(context, direction, this.settings.gap);
	}
}
