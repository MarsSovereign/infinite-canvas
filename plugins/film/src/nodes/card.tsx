import { useState, useSyncExternalStore } from "react";
import { Drama } from "lucide-react";
import type { CanvasNodeContext, CanvasNodeDefinition } from "@infinite-canvas/plugin-sdk";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import { Input } from "@infinite-canvas/plugin-sdk/ui/input";
import { Label } from "@infinite-canvas/plugin-sdk/ui/label";
import { Textarea } from "@infinite-canvas/plugin-sdk/ui/textarea";
import { CARD, cardImage, graphOf, str, useMediaUrl } from "../lib/film";

const field = { display: "grid", gap: 4 } as const;

function CardContent({ ctx }: { ctx: CanvasNodeContext }) {
    useSyncExternalStore(ctx.subscribe, ctx.getSnapshot);
    const meta = ctx.node.metadata ?? {};
    const location = meta.cardKind === "location";
    const url = useMediaUrl(ctx.images, cardImage(graphOf(ctx), ctx.node));
    const { text, muted, faint, stroke } = ctx.theme.node;
    return (
        <div style={{ height: "100%", display: "flex", gap: 10, padding: 12, boxSizing: "border-box", color: text, fontSize: 13, overflow: "hidden" }}>
            <div style={{ width: 96, flex: "none", borderRadius: 10, overflow: "hidden", border: `1px solid ${stroke}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {url ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ color: faint, fontSize: 11, padding: 6, textAlign: "center" }}>连一张定稿参考图</span>}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <div style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
                    <strong style={{ fontSize: 15 }}>{str(meta.cardName) || ctx.node.title}</strong>
                    <span style={{ color: muted, fontSize: 12 }}>{location ? "场景" : "角色"}{str(meta.speakerId) ? ` · ${str(meta.speakerId)}` : ""}</span>
                </div>
                <div style={{ color: muted, fontSize: 12, lineHeight: 1.4, overflow: "hidden" }}>{str(meta.cardDescription) || "（未填写外观描述）"}</div>
                {str(meta.voice) ? <div style={{ color: faint, fontSize: 12, lineHeight: 1.4 }}>音色：{str(meta.voice)}</div> : null}
            </div>
        </div>
    );
}

function CardPanel({ ctx, onClose }: { ctx: CanvasNodeContext; onClose: () => void }) {
    const meta = ctx.node.metadata ?? {};
    const [draft, setDraft] = useState({ cardName: str(meta.cardName), cardKind: str(meta.cardKind) || "character", speakerId: str(meta.speakerId), cardDescription: str(meta.cardDescription), voice: str(meta.voice) });
    const set = (key: keyof typeof draft) => ({ value: draft[key], onChange: (event: { currentTarget: { value: string } }) => setDraft({ ...draft, [key]: event.currentTarget.value }) });
    const save = async () => {
        await ctx.updateMetadata(draft);
        if (draft.cardName) await ctx.updateNode({ title: draft.cardName });
        onClose();
    };
    return (
        <div data-canvas-no-zoom className="rounded-2xl border shadow-2xl backdrop-blur" style={{ display: "grid", gap: 12, width: 560, maxWidth: "90vw", padding: 12, fontSize: 14, boxSizing: "border-box", background: ctx.theme.toolbar.panel, borderColor: ctx.theme.toolbar.border, color: ctx.theme.node.text }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto 90px", alignItems: "end", gap: 12 }}>
                <div style={field}><Label>名称</Label><Input {...set("cardName")} /></div>
                <div style={{ display: "flex", gap: 4 }}>
                    {(["character", "location"] as const).map((kind) => (
                        <Button key={kind} size="sm" variant={draft.cardKind === kind ? "secondary" : "ghost"} onClick={() => setDraft({ ...draft, cardKind: kind })}>{kind === "character" ? "角色" : "场景"}</Button>
                    ))}
                </div>
                <div style={field}><Label>说话人</Label><Input placeholder="S1" {...set("speakerId")} /></div>
            </div>
            <div style={field}><Label>外观 / 布局描述（镜头提示词原样引用）</Label><Textarea rows={3} {...set("cardDescription")} /></div>
            <div style={field}><Label>固定音色描述</Label><Textarea rows={2} {...set("voice")} /></div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <Button variant="ghost" onClick={onClose}>取消</Button>
                <Button onClick={() => void save()}>保存</Button>
            </div>
        </div>
    );
}

export const card: CanvasNodeDefinition = {
    type: CARD,
    title: "角色/场景卡",
    icon: <Drama size={16} />,
    description: "设定集里的角色或场景，上游连定稿参考图",
    defaultSize: { width: 340, height: 150 },
    defaultMetadata: { cardKind: "character", cardName: "", speakerId: "", cardDescription: "", voice: "" },
    minimapColor: "#ec4899",
    Content: CardContent,
    Panel: CardPanel,
    onDoubleClick: (ctx) => {
        ctx.openPanel();
        return true;
    },
};
