import { z } from "zod";
import { defineCommand } from "@infinite-canvas/plugin-sdk";
import type { CanvasDocumentOp, PluginCommand } from "@infinite-canvas/plugin-sdk";
import { plugin } from "../setup";
import { acceptedTake, CARD, cardImage, clampDuration, graphOf, newId, num, SHOT, shotReferences, shotStatus, sortedShots, str, TIMELINE } from "../lib/film";

const statusSchema = z.enum(["planned", "generating", "review", "accepted", "rejected"]);
const cardSchema = z.object({
    key: z.string().min(1).describe("卡片标识，镜头的 refs 用它引用"),
    kind: z.enum(["character", "location"]),
    name: z.string().min(1),
    speakerId: z.string().optional(),
    description: z.string().optional().describe("外观或场景布局描述，镜头提示词原样引用"),
    voice: z.string().optional().describe("固定音色描述"),
    imageUrl: z.string().optional().describe("定稿参考图地址（http/https 或 data URL）"),
}).strict();
const shotSchema = z.object({
    shotId: z.string().min(1),
    order: z.number().int().optional(),
    duration: z.number().optional().describe("秒，2–15"),
    dialogue: z.string().optional(),
    action: z.string().optional(),
    continuity: z.string().optional(),
    prompt: z.string().optional().describe("H3 六段式提示词，<Picture N> 对应 refs 顺序"),
    refs: z.array(z.string()).optional().describe("按 <Picture N> 顺序列出的卡片 key"),
    status: statusSchema.optional(),
    takes: z.array(z.object({ url: z.string().min(1), title: z.string().optional(), accepted: z.boolean().optional() }).strict()).optional().describe("已生成的片段，可播放地址"),
}).strict();

export const importStoryboard = defineCommand({
    id: "film:import-storyboard",
    scope: "project",
    input: z.object({ cards: z.array(cardSchema), shots: z.array(shotSchema).min(1), x: z.number().optional(), y: z.number().optional() }).strict(),
    output: z.object({ cards: z.record(z.string()), shots: z.record(z.string()), timeline: z.string() }).strict(),
});

export const readStoryboard = defineCommand({
    id: "film:read-storyboard",
    scope: "project",
    input: z.object({}).strict(),
    output: z.object({
        cards: z.array(z.object({ nodeId: z.string(), name: z.string(), kind: z.string(), speakerId: z.string(), description: z.string(), voice: z.string(), hasImage: z.boolean() })),
        shots: z.array(z.object({
            nodeId: z.string(), shotId: z.string(), order: z.number(), duration: z.number(), status: statusSchema,
            dialogue: z.string(), action: z.string(), continuity: z.string(), prompt: z.string(), references: z.array(z.string()),
            acceptedTake: z.object({ nodeId: z.string(), title: z.string(), storageKey: z.string().optional(), url: z.string().optional() }).nullable(),
            errorDetails: z.string(),
        })),
    }),
});


async function imageNodeMetadata(url: string, signal: AbortSignal) {
    try {
        const blob = await (await fetch(url, { signal })).blob();
        const stored = await plugin()!.images.store(blob, signal);
        return { content: stored.url, storageKey: stored.storageKey, status: "success" as const, naturalWidth: stored.width, naturalHeight: stored.height, bytes: stored.bytes, mimeType: stored.mimeType };
    } catch (error) {
        signal.throwIfAborted();
        console.warn("[film] keep remote image", error);
        return { content: url, status: "success" as const };
    }
}

type Input = z.infer<typeof importStoryboard.input>;
type Output = z.infer<typeof importStoryboard.output>;

/** 角色卡和场景卡在左列（定稿图在卡片左侧），镜头按顺序排成每行 4 个，已有片段接在镜头右侧，时间线在最下方。 */
export const importCommand: PluginCommand<Input, Output> = {
    command: importStoryboard,
    title: "导入短片分镜",
    run: async (input, { canvas, signal }) => {
        if (!canvas || !plugin()) throw new Error("请先打开画布");
        const nodes = canvas.getNodes();
        const x0 = input.x ?? (nodes.length ? Math.max(...nodes.map((node) => node.position.x + node.width)) + 200 : 0);
        const y0 = input.y ?? 0;
        const ops: CanvasDocumentOp[] = [];
        const connect = (from: string, to: string) => ops.push({ type: "connect_nodes", connection: { id: newId("film-link"), fromNodeId: from, toNodeId: to } });
        const cardIds: Record<string, string> = {};
        for (const [index, card] of input.cards.entries()) {
            const id = newId("film-card");
            const y = y0 + index * 200;
            cardIds[card.key] = id;
            ops.push({ type: "add_node", node: { id, type: CARD, title: card.name, position: { x: x0 + 260, y }, width: 340, height: 150, metadata: { cardKind: card.kind, cardName: card.name, speakerId: card.speakerId ?? "", cardDescription: card.description ?? "", voice: card.voice ?? "" } } });
            if (card.imageUrl) {
                const imageId = newId("film-image");
                ops.push({ type: "add_node", node: { id: imageId, type: "image", title: `${card.name} 定稿`, position: { x: x0, y }, width: 200, height: 200, metadata: await imageNodeMetadata(card.imageUrl, signal) } });
                connect(imageId, id);
            }
        }
        const shotIds: Record<string, string> = {};
        const shotsX = x0 + 760;
        const ordered = [...input.shots].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        for (const [index, item] of ordered.entries()) {
            const id = newId("film-shot");
            const x = shotsX + (index % 4) * 760;
            const y = y0 + Math.floor(index / 4) * 520;
            shotIds[item.shotId] = id;
            const takes = item.takes ?? [];
            const takeIds = takes.map(() => newId("film-take"));
            const accepted = takes.findIndex((take) => take.accepted);
            ops.push({ type: "add_node", node: { id, type: SHOT, title: item.shotId, position: { x, y }, width: 360, height: 280, metadata: {
                shotId: item.shotId, order: item.order ?? index + 1, duration: clampDuration(item.duration ?? 5), dialogue: item.dialogue ?? "", action: item.action ?? "", continuity: item.continuity ?? "", prompt: item.prompt ?? "",
                shotStatus: item.status ?? (takes.length ? "review" : "planned"), takeCount: takes.length, ...(takes.length ? { acceptedVideoId: takeIds[accepted >= 0 ? accepted : takes.length - 1] } : {}),
            } } });
            for (const key of item.refs ?? []) if (cardIds[key]) connect(cardIds[key], id);
            for (const [row, take] of takes.entries()) {
                ops.push({ type: "add_node", node: { id: takeIds[row], type: "video", title: take.title ?? `${item.shotId} · 第 ${row + 1} 条`, position: { x: x + 408, y: y + row * 204 }, width: 320, height: 180, metadata: { content: take.url, status: "success", mimeType: "video/mp4" } } });
                connect(id, takeIds[row]);
            }
        }
        const timelineId = newId("film-timeline");
        const rows = Math.ceil(ordered.length / 4);
        ops.push({ type: "add_node", node: { id: timelineId, type: TIMELINE, title: "时间线", position: { x: shotsX, y: y0 + Math.max(rows * 520, input.cards.length * 200) + 40 }, width: 1480, height: 150, metadata: {} } });
        signal.throwIfAborted();
        await canvas.transact(ops, { signal });
        return { cards: cardIds, shots: shotIds, timeline: timelineId };
    },
};

export const readCommand: PluginCommand<z.infer<typeof readStoryboard.input>, z.infer<typeof readStoryboard.output>> = {
    command: readStoryboard,
    title: "读取短片分镜",
    run: (_, { canvas }) => {
        if (!canvas) throw new Error("请先打开画布");
        const graph = graphOf(canvas);
        return {
            cards: graph.nodes.filter((node) => node.type === CARD).map((node) => ({
                nodeId: node.id, name: str(node.metadata?.cardName) || node.title, kind: str(node.metadata?.cardKind) || "character", speakerId: str(node.metadata?.speakerId),
                description: str(node.metadata?.cardDescription), voice: str(node.metadata?.voice), hasImage: Boolean(cardImage(graph, node)),
            })),
            shots: sortedShots(graph.nodes).map((node) => {
                const take = acceptedTake(graph, node);
                return {
                    nodeId: node.id, shotId: str(node.metadata?.shotId) || node.title, order: num(node.metadata?.order, 0), duration: num(node.metadata?.duration, 5), status: shotStatus(node),
                    dialogue: str(node.metadata?.dialogue), action: str(node.metadata?.action), continuity: str(node.metadata?.continuity), prompt: str(node.metadata?.prompt),
                    references: shotReferences(graph, node).map((ref) => ref.node.title), errorDetails: str(node.metadata?.errorDetails),
                    acceptedTake: take ? { nodeId: take.id, title: take.title, ...(str(take.metadata?.storageKey) ? { storageKey: str(take.metadata?.storageKey) } : {}), ...(str(take.metadata?.content) ? { url: str(take.metadata?.content) } : {}) } : null,
                };
            }),
        };
    },
};
