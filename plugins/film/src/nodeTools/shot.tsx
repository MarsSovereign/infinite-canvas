import { Check, Clapperboard, Pencil, RotateCcw } from "lucide-react";
import type { NodeToolContribution } from "@infinite-canvas/plugin-sdk";
import { CARD, SHOT, shotStatus } from "../lib/film";
import { generateShot } from "../lib/generate";

export const editShot: NodeToolContribution = {
    resolve: (ctx) => ctx.node.type === SHOT || ctx.node.type === CARD ? { title: ctx.node.type === SHOT ? "编辑镜头" : "编辑卡片", label: "编辑", icon: <Pencil size={16} />, run: () => ctx.openPanel() } : null,
};

export const generate: NodeToolContribution = {
    resolve: (ctx) => {
        if (ctx.node.type !== SHOT) return null;
        const busy = shotStatus(ctx.node) === "generating";
        return { title: "用当前视频模型生成一条", label: busy ? "生成中" : "生成", icon: <Clapperboard size={16} />, disabled: busy, run: () => generateShot(ctx) };
    },
};

export const accept: NodeToolContribution = {
    resolve: (ctx) => {
        if (ctx.node.type !== SHOT) return null;
        const accepted = shotStatus(ctx.node) === "accepted";
        return { title: accepted ? "取消通过" : "采用当前这一条", label: "通过", icon: <Check size={16} />, active: accepted, run: () => ctx.updateMetadata({ shotStatus: accepted ? "review" : "accepted" }) };
    },
};

export const reject: NodeToolContribution = {
    resolve: (ctx) => ctx.node.type === SHOT ? { title: "标记需要重拍", label: "重拍", icon: <RotateCcw size={16} />, danger: true, run: () => ctx.updateMetadata({ shotStatus: "rejected" }) } : null,
};
