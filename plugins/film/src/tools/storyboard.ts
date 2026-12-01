import type { PluginAgentTool } from "@infinite-canvas/plugin-sdk";
import { importStoryboard, readStoryboard } from "../commands/storyboard";

export const importTool: PluginAgentTool = {
    command: importStoryboard,
    description: "把一部短片的分镜铺到当前画布：角色/场景卡（可带定稿图地址）、按顺序排列的镜头（台词、动作、衔接、H3 提示词，refs 按 <Picture N> 顺序连到卡片）、已有片段和一条时间线。返回卡片 key 与镜头编号对应的节点 ID。",
};

export const readTool: PluginAgentTool = {
    command: readStoryboard,
    readOnly: true,
    description: "读取当前画布上的短片分镜：全部角色/场景卡，以及按顺序排列的镜头（状态、时长、台词、动作、衔接、提示词、参考顺序和采用的片段）。用户在画布上改过分镜后，先用它读回再继续制作。",
};
