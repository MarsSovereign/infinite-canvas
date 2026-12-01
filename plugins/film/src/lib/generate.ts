import { tasks } from "@infinite-canvas/plugin-sdk/builtin";
import type { CanvasNodeContext, GenerateVideoResult, PluginTaskHandle, TasksCapability } from "@infinite-canvas/plugin-sdk";
import { blobToDataUrl, graphOf, newId, num, shotReferences, str, takesOf } from "./film";

function message(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

/** 按连线顺序取参考图，用当前视频模型提交一条；有参考时固定按「全能参考」，不会把角色和场景当成首尾帧。 */
export async function generateShot(ctx: CanvasNodeContext) {
    const shot = ctx.node;
    const prompt = str(shot.metadata?.prompt).trim();
    if (!prompt) {
        await ctx.updateMetadata({ shotStatus: "rejected", errorDetails: "镜头还没有提示词，双击镜头填写" });
        return;
    }
    const signal = ctx.scope.signal;
    try {
        const refs = shotReferences(graphOf(ctx), shot);
        const missing = refs.find((ref) => !ref.image);
        if (missing) throw new Error(`参考「${missing.node.title}」还没有定稿图`);
        await ctx.updateMetadata({ shotStatus: "generating", errorDetails: "", pendingTask: null });
        const references = await Promise.all(refs.map(async ({ image }) => blobToDataUrl(await ctx.images.read(str(image!.metadata?.storageKey) || undefined, str(image!.metadata?.content) || undefined, signal))));
        const input = { prompt, references, seconds: String(num(shot.metadata?.duration, 5)) };
        // 指定模式需要宿主支持 mode；旧宿主在提交前就拒绝该字段，这时按宿主的视频模式设置再提交一次。
        const submitted = await ctx.models.submitVideo({ ...input, mode: references.length ? "reference" : "frames" }).catch((error: unknown) => {
            if ((error as { code?: string } | null)?.code !== "PLUGIN_CONTRACT_MISMATCH") throw error;
            return ctx.models.submitVideo(input);
        });
        if (submitted.kind === "completed") await addTake(ctx, submitted.result);
        else await ctx.updateMetadata({ pendingTask: submitted.handle });
    } catch (error) {
        if (signal.aborted) return;
        await ctx.updateMetadata({ shotStatus: "rejected", errorDetails: message(error), pendingTask: null });
    }
}

/** 生成结果作为下游视频节点保留，最新一条设为采用，镜头进入待审。 */
export async function addTake(ctx: CanvasNodeContext, result: GenerateVideoResult) {
    const shot = ctx.getNode(ctx.node.id);
    if (!shot) return;
    const take = num(shot.metadata?.takeCount, 0) + 1;
    const id = newId(`${shot.id}-take${take}`);
    const width = 320;
    const height = result.width && result.height ? Math.round((width * result.height) / result.width) : 180;
    const row = takesOf(graphOf(ctx), shot).length;
    await ctx.transact([
        {
            type: "add_node",
            node: {
                id,
                type: "video",
                title: `${str(shot.metadata?.shotId) || shot.title} · 第 ${take} 条`,
                position: { x: shot.position.x + shot.width + 48, y: shot.position.y + row * (height + 24) },
                width,
                height,
                metadata: { content: result.url ?? "", storageKey: result.storageKey, status: "success", mimeType: result.mimeType, naturalWidth: result.width, naturalHeight: result.height, durationMs: result.durationMs },
            },
        },
        { type: "connect_nodes", connection: { id: newId("film-take"), fromNodeId: shot.id, toNodeId: id } },
        { type: "update_node", id: shot.id, metadata: { shotStatus: "review", takeCount: take, acceptedVideoId: id, pendingTask: null, errorDetails: "" } },
    ]);
}

const polling = new Set<string>();

/** 刷新页面或重新打开画布后，继续查询已提交的任务。 */
export function watchTask(ctx: CanvasNodeContext, handle: PluginTaskHandle) {
    if (polling.has(handle.token)) return () => {};
    polling.add(handle.token);
    const reader = ctx.plugin.capabilities.get<TasksCapability>(tasks, ctx.plugin.scope);
    let stopped = false;
    const tick = async () => {
        if (stopped || ctx.scope.signal.aborted) return;
        try {
            const state = await reader!.read(handle);
            if (stopped) return;
            if (state.status === "completed") {
                await addTake(ctx, state.result);
                return finish();
            }
            if (state.status !== "pending" && state.status !== "paused") {
                await ctx.updateMetadata({ shotStatus: "rejected", errorDetails: state.status === "failed" ? "视频生成失败，可在模型服务里查看原因" : "视频任务已中断", pendingTask: null });
                return finish();
            }
        } catch (error) {
            if (stopped || ctx.scope.signal.aborted) return;
            await ctx.updateMetadata({ shotStatus: "rejected", errorDetails: message(error), pendingTask: null });
            return finish();
        }
        timer = window.setTimeout(tick, 4000);
    };
    let timer = window.setTimeout(tick, 1000);
    function finish() {
        stopped = true;
        polling.delete(handle.token);
        window.clearTimeout(timer);
    }
    return finish;
}
