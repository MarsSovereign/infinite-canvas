import { useEffect, useState, useSyncExternalStore } from "react";
import { Clapperboard } from "lucide-react";
import type { CanvasNodeContext, CanvasNodeDefinition, ReadonlyCanvasNode } from "@infinite-canvas/plugin-sdk";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import { Input } from "@infinite-canvas/plugin-sdk/ui/input";
import { Label } from "@infinite-canvas/plugin-sdk/ui/label";
import { Textarea } from "@infinite-canvas/plugin-sdk/ui/textarea";
import { acceptedTake, clampDuration, graphOf, num, pendingTask, SHOT, shotReferences, shotStatus, STATUS_COLOR, STATUS_LABEL, str, useMediaUrl, type ShotStatus } from "../lib/film";
import { watchTask } from "../lib/generate";

const field = { display: "grid", gap: 4 } as const;

export function StatusChip({ status }: { status: ShotStatus }) {
    return <span style={{ fontSize: 11, padding: "1px 8px", borderRadius: 999, background: STATUS_COLOR[status], color: "#fff", whiteSpace: "nowrap" }}>{STATUS_LABEL[status]}</span>;
}

function RefThumb({ ctx, node, image, index }: { ctx: CanvasNodeContext; node: ReadonlyCanvasNode; image: ReadonlyCanvasNode | null; index: number }) {
    const url = useMediaUrl(ctx.images, image);
    const { stroke, faint } = ctx.theme.node;
    return (
        <div title={`<Picture ${index + 1}> ${node.title}`} style={{ width: 44, height: 44, borderRadius: 8, overflow: "hidden", border: `1px solid ${stroke}`, position: "relative", flex: "none" }}>
            {url ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ fontSize: 10, color: faint, padding: 4 }}>无图</div>}
            <span style={{ position: "absolute", left: 3, bottom: 1, fontSize: 10, color: "#fff", textShadow: "0 0 3px #000" }}>{index + 1}</span>
        </div>
    );
}

function ShotContent({ ctx }: { ctx: CanvasNodeContext }) {
    useSyncExternalStore(ctx.subscribe, ctx.getSnapshot);
    const graph = graphOf(ctx);
    const meta = ctx.node.metadata ?? {};
    const status = shotStatus(ctx.node);
    const refs = shotReferences(graph, ctx.node);
    const take = acceptedTake(graph, ctx.node);
    const task = pendingTask(ctx.node);
    useEffect(() => (task ? watchTask(ctx, task) : undefined), [task?.token]);
    const { text, muted, faint } = ctx.theme.node;
    return (
        <div style={{ height: "100%", display: "flex", flexDirection: "column", gap: 8, padding: 12, boxSizing: "border-box", color: text, fontSize: 13, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <strong style={{ fontSize: 15 }}>{str(meta.shotId) || ctx.node.title}</strong>
                <span style={{ color: muted }}>{num(meta.duration, 5)} 秒 · {refs.length ? `${refs.length} 个参考` : "无参考"}</span>
                <span style={{ flex: 1 }} />
                <StatusChip status={status} />
            </div>
            <div style={{ display: "flex", gap: 6, minHeight: 44 }}>
                {refs.length
                    ? refs.map((ref, index) => <RefThumb key={ref.node.id} ctx={ctx} node={ref.node} image={ref.image} index={index} />)
                    : <div style={{ color: faint, fontSize: 12, alignSelf: "center" }}>把角色卡、场景卡或图片连到这里作为参考（按连线顺序）</div>}
            </div>
            {str(meta.dialogue) ? <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.45 }}>{str(meta.dialogue)}</div> : <div style={{ color: faint }}>（无台词）</div>}
            {str(meta.action) ? <div style={{ color: muted, whiteSpace: "pre-wrap", lineHeight: 1.4, fontSize: 12 }}>{str(meta.action)}</div> : null}
            {str(meta.continuity) ? <div style={{ color: faint, fontSize: 12 }}>衔接：{str(meta.continuity)}</div> : null}
            {status === "rejected" && str(meta.errorDetails) ? <div style={{ color: STATUS_COLOR.rejected, fontSize: 12 }}>{str(meta.errorDetails)}</div> : null}
            <span style={{ flex: 1 }} />
            <div style={{ color: faint, fontSize: 11 }}>{take ? `采用：${take.title}` : str(meta.prompt) ? "提示词已就绪" : "缺少提示词，双击填写"}</div>
        </div>
    );
}

function ShotPanel({ ctx, onClose }: { ctx: CanvasNodeContext; onClose: () => void }) {
    const meta = ctx.node.metadata ?? {};
    const [draft, setDraft] = useState({
        shotId: str(meta.shotId),
        duration: String(num(meta.duration, 5)),
        dialogue: str(meta.dialogue),
        action: str(meta.action),
        continuity: str(meta.continuity),
        prompt: str(meta.prompt),
    });
    const set = (key: keyof typeof draft) => ({ value: draft[key], onChange: (event: { currentTarget: { value: string } }) => setDraft({ ...draft, [key]: event.currentTarget.value }) });
    const save = async () => {
        await ctx.updateMetadata({ ...draft, duration: clampDuration(draft.duration) });
        if (draft.shotId) await ctx.updateNode({ title: draft.shotId });
        onClose();
    };
    return (
        <div data-canvas-no-zoom className="rounded-2xl border shadow-2xl backdrop-blur" style={{ display: "grid", gap: 12, width: 560, maxWidth: "90vw", padding: 12, fontSize: 14, boxSizing: "border-box", background: ctx.theme.toolbar.panel, borderColor: ctx.theme.toolbar.border, color: ctx.theme.node.text }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: 12 }}>
                <div style={field}><Label>镜头编号</Label><Input {...set("shotId")} /></div>
                <div style={field}><Label>时长（秒，2–15）</Label><Input type="number" min={2} max={15} {...set("duration")} /></div>
            </div>
            <div style={field}><Label>台词</Label><Textarea rows={2} {...set("dialogue")} /></div>
            <div style={field}><Label>动作要点</Label><Textarea rows={2} {...set("action")} /></div>
            <div style={field}><Label>与下一镜的衔接</Label><Input {...set("continuity")} /></div>
            <div style={field}><Label>{"H3 提示词（六段式，<Picture N> 按上游连线顺序）"}</Label><Textarea rows={10} style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }} {...set("prompt")} /></div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <Button variant="ghost" onClick={onClose}>取消</Button>
                <Button onClick={() => void save()}>保存</Button>
            </div>
        </div>
    );
}

export const shot: CanvasNodeDefinition = {
    type: SHOT,
    title: "镜头",
    icon: <Clapperboard size={16} />,
    description: "一个 5–15 秒的连续镜头，按连线参考生成",
    defaultSize: { width: 360, height: 280 },
    defaultMetadata: { shotId: "", order: 0, duration: 5, dialogue: "", action: "", continuity: "", prompt: "", shotStatus: "planned", takeCount: 0 },
    minimapColor: "#6366f1",
    Content: ShotContent,
    Panel: ShotPanel,
    onDoubleClick: (ctx) => {
        ctx.openPanel();
        return true;
    },
};
