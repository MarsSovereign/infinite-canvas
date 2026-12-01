import { useEffect, useState } from "react";
import type { CanvasNodeContext, PluginTaskHandle, ReadonlyCanvasConnection, ReadonlyCanvasNode } from "@infinite-canvas/plugin-sdk";

// 字段约定与 OpenMontage ai-short-film 流程的 canvas_storyboard 导出一致。
export const SHOT = "film:shot";
export const CARD = "film:card";
export const TIMELINE = "film:timeline";

export type ShotStatus = "planned" | "generating" | "review" | "accepted" | "rejected";
export const STATUS_LABEL: Record<ShotStatus, string> = { planned: "待生成", generating: "生成中", review: "待审", accepted: "已通过", rejected: "需重拍" };
export const STATUS_COLOR: Record<ShotStatus, string> = { planned: "#a8a29e", generating: "#3b82f6", review: "#f59e0b", accepted: "#22c55e", rejected: "#ef4444" };

export const str = (value: unknown) => (typeof value === "string" ? value : "");
export const num = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
export const clampDuration = (value: unknown) => Math.min(15, Math.max(2, Math.round(Number(value) || 5)));

export function shotStatus(node: ReadonlyCanvasNode): ShotStatus {
    const value = node.metadata?.shotStatus;
    return typeof value === "string" && value in STATUS_LABEL ? (value as ShotStatus) : "planned";
}

export function pendingTask(node: ReadonlyCanvasNode): PluginTaskHandle | null {
    const task = node.metadata?.pendingTask as PluginTaskHandle | undefined;
    return task && typeof task.token === "string" ? task : null;
}

type Graph = { nodes: readonly ReadonlyCanvasNode[]; connections: readonly ReadonlyCanvasConnection[] };

export function graphOf(ctx: Pick<CanvasNodeContext, "getNodes" | "getConnections">): Graph {
    return { nodes: ctx.getNodes(), connections: ctx.getConnections() };
}

/** 上游节点按连线先后排列；镜头提示词里的 <Picture N> 就是这个顺序。 */
export function upstream(graph: Graph, id: string) {
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    return graph.connections.filter((conn) => conn.toNodeId === id).map((conn) => byId.get(conn.fromNodeId)).filter((node): node is ReadonlyCanvasNode => Boolean(node));
}

export function downstream(graph: Graph, id: string) {
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    return graph.connections.filter((conn) => conn.fromNodeId === id).map((conn) => byId.get(conn.toNodeId)).filter((node): node is ReadonlyCanvasNode => Boolean(node));
}

const hasMedia = (node: ReadonlyCanvasNode) => Boolean(node.metadata?.storageKey || node.metadata?.content);

/** 卡片的定稿参考图：上游第一张有内容的图片。 */
export function cardImage(graph: Graph, card: ReadonlyCanvasNode) {
    return upstream(graph, card.id).find((node) => node.type === "image" && hasMedia(node)) ?? null;
}

/** 镜头的参考：直接连入的图片，或连入卡片的定稿图；顺序即 <Picture N>。 */
export function shotReferences(graph: Graph, shot: ReadonlyCanvasNode) {
    return upstream(graph, shot.id)
        .filter((node) => node.type === "image" || node.type === CARD)
        .map((node) => ({ node, image: node.type === CARD ? cardImage(graph, node) : hasMedia(node) ? node : null }));
}

export function takesOf(graph: Graph, shot: ReadonlyCanvasNode) {
    return downstream(graph, shot.id).filter((node) => node.type === "video" && hasMedia(node));
}

/** 采用的一条：标记的那条，否则最新一条。 */
export function acceptedTake(graph: Graph, shot: ReadonlyCanvasNode) {
    const takes = takesOf(graph, shot);
    const accepted = str(shot.metadata?.acceptedVideoId);
    return takes.find((node) => node.id === accepted) ?? takes[takes.length - 1] ?? null;
}

export function sortedShots(nodes: readonly ReadonlyCanvasNode[]) {
    return nodes.filter((node) => node.type === SHOT).sort((a, b) => num(a.metadata?.order, 0) - num(b.metadata?.order, 0) || str(a.metadata?.shotId).localeCompare(str(b.metadata?.shotId)));
}

type MediaReader = { read(storageKey: string | undefined, url: string | undefined, signal: AbortSignal): Promise<Blob> };

/** 节点里的图片或视频转成可展示地址；已保存的文件按 storageKey 读取，卸载时释放。 */
export function useMediaUrl(reader: MediaReader, node: ReadonlyCanvasNode | null) {
    const storageKey = str(node?.metadata?.storageKey) || undefined;
    const content = str(node?.metadata?.content) || undefined;
    const [url, setUrl] = useState<string | undefined>(undefined);
    useEffect(() => {
        setUrl(undefined);
        if (!storageKey) {
            setUrl(content);
            return;
        }
        const controller = new AbortController();
        let objectUrl: string | undefined;
        reader.read(storageKey, content, controller.signal).then((blob) => {
            if (controller.signal.aborted) return;
            objectUrl = URL.createObjectURL(blob);
            setUrl(objectUrl);
        }).catch(() => { if (!controller.signal.aborted) setUrl(content); });
        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [reader, storageKey, content]);
    return url;
}

export function blobToDataUrl(blob: Blob) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

export function newId(prefix: string) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}
