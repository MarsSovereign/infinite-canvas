import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Film } from "lucide-react";
import { canvasFocusNode } from "@infinite-canvas/plugin-sdk/builtin";
import type { CanvasNodeContext, CanvasNodeDefinition, ReadonlyCanvasNode } from "@infinite-canvas/plugin-sdk";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import { acceptedTake, graphOf, num, shotStatus, sortedShots, STATUS_COLOR, str, TIMELINE, useMediaUrl } from "../lib/film";

function Player({ ctx, take, onEnded }: { ctx: CanvasNodeContext; take: ReadonlyCanvasNode; onEnded: () => void }) {
    const url = useMediaUrl(ctx.media, take);
    const ref = useRef<HTMLVideoElement>(null);
    useEffect(() => { if (url) void ref.current?.play().catch(() => {}); }, [url]);
    return <video ref={ref} src={url} controls onEnded={onEnded} style={{ width: "100%", maxHeight: 220, borderRadius: 8, background: "#000" }} />;
}

function TimelineContent({ ctx }: { ctx: CanvasNodeContext }) {
    useSyncExternalStore(ctx.subscribe, ctx.getSnapshot);
    const graph = graphOf(ctx);
    const shots = sortedShots(graph.nodes);
    const total = shots.reduce((sum, shot) => sum + num(shot.metadata?.duration, 5), 0);
    const accepted = shots.filter((shot) => shotStatus(shot) === "accepted");
    const playlist = accepted.map((shot) => acceptedTake(graph, shot)).filter((node): node is ReadonlyCanvasNode => Boolean(node));
    const [playing, setPlaying] = useState(-1);
    const { text, muted, faint, stroke } = ctx.theme.node;
    const minutes = `${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, "0")}`;
    const focus = (id: string) => void ctx.commands.execute(canvasFocusNode, { nodeId: id }, { scope: ctx.scope }).catch(() => {});
    return (
        <div style={{ height: "100%", display: "flex", flexDirection: "column", gap: 8, padding: 12, boxSizing: "border-box", color: text, fontSize: 13 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <strong style={{ fontSize: 15 }}>时间线</strong>
                <span style={{ color: muted }}>{shots.length} 个镜头 · 计划 {minutes} · 已通过 {accepted.length}/{shots.length}</span>
                <span style={{ flex: 1 }} />
                <Button size="sm" variant="ghost" disabled={!playlist.length} onPointerDown={(event) => event.stopPropagation()} onClick={() => setPlaying(playing >= 0 ? -1 : 0)}>
                    {playing >= 0 ? "停止" : "连播已通过镜头"}
                </Button>
            </div>
            {playing >= 0 && playlist[playing] ? <Player ctx={ctx} take={playlist[playing]} onEnded={() => setPlaying(playing + 1 < playlist.length ? playing + 1 : -1)} /> : null}
            <div data-canvas-no-zoom style={{ display: "flex", gap: 4, overflowX: "auto", paddingBottom: 4 }}>
                {shots.map((shot) => (
                    <button
                        key={shot.id}
                        type="button"
                        title={str(shot.metadata?.dialogue) || shot.title}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => focus(shot.id)}
                        style={{ flex: "none", width: Math.max(48, num(shot.metadata?.duration, 5) * 12), height: 48, borderRadius: 8, border: `1px solid ${stroke}`, borderBottom: `4px solid ${STATUS_COLOR[shotStatus(shot)]}`, background: "transparent", color: text, cursor: "pointer", fontSize: 11, textAlign: "left", padding: "4px 6px", overflow: "hidden" }}
                    >
                        <div style={{ fontWeight: 600 }}>{str(shot.metadata?.shotId) || shot.title}</div>
                        <div style={{ color: faint }}>{num(shot.metadata?.duration, 5)}s</div>
                    </button>
                ))}
                {!shots.length ? <div style={{ color: faint }}>画布上还没有镜头节点</div> : null}
            </div>
        </div>
    );
}

export const timeline: CanvasNodeDefinition = {
    type: TIMELINE,
    title: "时间线",
    icon: <Film size={16} />,
    description: "汇总全部镜头的顺序、时长与状态，连播已通过的镜头",
    defaultSize: { width: 720, height: 150 },
    minimapColor: "#14b8a6",
    hasSourceHandle: false,
    hidePanel: true,
    Content: TimelineContent,
};
