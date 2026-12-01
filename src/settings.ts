import { type App, PluginSettingTab, Setting, Notice } from 'obsidian';
import type CanvasExtras from './main';
export interface ExtrasSettings {
	gap: number;
	zoomSpeed: number;
	autoFit: boolean;
	editorScrollbar: boolean;
	maxWidth: number;
}
function validGap(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10000;
}

function validZoomSpeed(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0.1 && value <= 5;
}

export function readSettings(saved: Partial<ExtrasSettings> | null): ExtrasSettings {
	const maxWidth = saved?.maxWidth;
	return {
		gap: validGap(saved?.gap) ? saved.gap : 80,
		zoomSpeed: validZoomSpeed(saved?.zoomSpeed) ? saved.zoomSpeed : 1,
		autoFit: saved?.autoFit === true,
		editorScrollbar: saved?.editorScrollbar === true,
		maxWidth: typeof maxWidth === 'number' && Number.isInteger(maxWidth) && maxWidth >= 100 && maxWidth <= 4000 ? maxWidth : 500,
	};
}
export class ExtrasSettingsTab extends PluginSettingTab {
	constructor(app: App, readonly plugin: CanvasExtras) {
		super(app, plugin);
	}

	display() {
		this.containerEl.empty();
		const fitSetting = new Setting(this.containerEl).setName('自动调整文本卡片大小')
			.setDesc('最大宽度（100–4000 画布像素），已包含滚动条占位。');
		new Setting(this.containerEl)
			.setName('编辑时预留滚动条空间')
			.setDesc('在编辑区预留与预览相同的宽度，隐藏滚动条外观，仍可滚动。')
			.addToggle(toggle => toggle.setValue(this.plugin.settings.editorScrollbar).onChange(async enabled => {
				this.plugin.settings.editorScrollbar = enabled;
				this.plugin.configureAutoFit();
				await this.plugin.saveData(this.plugin.settings);
			}));
		new Setting(this.containerEl)
			.setName('默认节点间隔')
			.setDesc('父节点与子节点边缘之间的距离，单位为画布像素。范围 0–10000，默认 80；对新建节点生效。')
			.addText(text => {
				text.setPlaceholder('80').setValue(String(this.plugin.settings.gap));
				text.inputEl.type = 'number';
				text.inputEl.min = '0';
				text.inputEl.max = '10000';
				text.inputEl.step = 'any';
				text.onChange(async value => {
					const gap = value.trim() === '' ? NaN : Number(value);
					text.inputEl.setCustomValidity(validGap(gap) ? '' : '请输入 0–10000 之间的数字');
					if (!validGap(gap)) return;
					this.plugin.settings.gap = gap;
					try { await this.plugin.saveData(this.plugin.settings); }
					catch (error) {
						console.error('[Canvas Extras] Settings save failed', error);
						new Notice('间隔设置保存失败，请重试。');
					}
				});
			});
		new Setting(this.containerEl)
			.setName('缩放速度')
			.setDesc('Ctrl + 中键拖动的速度倍率：默认 1，0.5 更慢，2 更快。范围 0.1–5，修改后立即生效。')
			.addText(text => {
				text.setPlaceholder('1').setValue(String(this.plugin.settings.zoomSpeed));
				text.inputEl.type = 'number';
				text.inputEl.min = '0.1';
				text.inputEl.max = '5';
				text.inputEl.step = '0.1';
				text.onChange(async value => {
					const speed = value.trim() === '' ? NaN : Number(value);
					text.inputEl.setCustomValidity(validZoomSpeed(speed) ? '' : '请输入 0.1–5 之间的数字');
					if (!validZoomSpeed(speed)) return;
					this.plugin.settings.zoomSpeed = speed;
					try { await this.plugin.saveData(this.plugin.settings); }
					catch (error) {
						console.error('[Canvas Extras] Settings save failed', error);
						new Notice('缩放速度保存失败，请重试。');
					}
				});
			});
		fitSetting
			.addText(text => {
				text.setValue(String(this.plugin.settings.maxWidth));
				text.inputEl.ariaLabel = '文本卡片最大宽度';
				Object.assign(text.inputEl, {type:'number', min:'100', max:'4000', step:'1'});
				text.onChange(async value => {
					const width = Number(value);
					if (!Number.isInteger(width) || width < 100 || width > 4000) return;
					this.plugin.settings.maxWidth = width;
					await this.plugin.saveData(this.plugin.settings);
				});
			})
			.addToggle(toggle =>
				toggle.setValue(this.plugin.settings.autoFit).onChange(async enabled => {
					this.plugin.settings.autoFit = enabled;
					this.plugin.configureAutoFit();
					await this.plugin.saveData(this.plugin.settings);
				}));
		this.containerEl.createEl('p', { text: 'Alt + ← 创建父节点，仅避让选中节点的直接父节点；其他方向创建子节点仅避让直接子节点。左建向上、右建向下、上建向右、下建向左。' });
		this.containerEl.createEl('p', { text: '按住控制键和鼠标中键上下拖动：向上放大画布，向下缩小，以按下位置为缩放中心。松开任一按键结束缩放。' });
	}
}
