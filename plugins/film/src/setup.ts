import type { PluginContext } from "@infinite-canvas/plugin-sdk";

// 命令拿不到插件上下文，启用时记下，导入分镜时用它保存下载的定稿图。
let current: PluginContext | null = null;

export const plugin = () => current;

export function setup(ctx: PluginContext) {
    current = ctx;
    return () => { if (current === ctx) current = null; };
}
