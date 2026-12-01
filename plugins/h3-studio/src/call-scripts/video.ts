import { scriptSource } from "./shared";

// 创建时提交一个 Studio 视频任务，返回任务编号；应用按间隔带 taskId 再次调用，查询一次即返回。
const source = scriptSource([
    "MiniMax-H3 Studio 视频：POST {Studio}/api/jobs 提交表单，GET /api/jobs/{id} 查询。",
    "模型名填 Studio 的模型选择（/api/presets 的 loras，如 fasth3-omniref、larryvrh-v4-sparse），",
    "填 h3 时由 Studio 按模式和清晰度选推荐值。",
    "首尾帧模式：无图为文生视频，第 1 张为首帧，第 2 张为尾帧。",
    "全能参考模式：图片作为 ref_image（最多 6 张），视频作为 ref_video（最多 3 段，每段至少 2 秒）。",
    "第一段音频在两种模式下都作为引导音频。",
    "时长限制在 2–15 秒；480p 及以下对应 Studio 544p，其余对应 768p。",
], String.raw`const {
    model,
    prompt,
    images,
    videos,
    audios,
    taskId,
    options,
    utils,
} = params;

if (taskId) {
    const state = await call("get", "/api/jobs/" + encodeURIComponent(taskId));
    if (state.status === "failed" || state.status === "canceled") {
        return {
            status: "failed",
            message: jobError(state),
        };
    }
    if (state.status === "done" && state.video_url) {
        return {
            status: "completed",
            result: {
                url: studio + state.video_url,
            },
        };
    }
    return { status: "pending" };
}

const form = new FormData();
form.set("kind", "video");
form.set("prompt", prompt);
form.set("duration", String(Math.min(15, Math.max(2, Number(options.seconds) || 5))));
form.set("resolution", (parseInt(options.resolution, 10) || 768) <= 600 ? "544p" : "768p");
form.set("aspect_ratio", snapRatio(options.ratio, "16:9"));
if (model && !["h3", "auto", "default"].includes(model)) {
    form.set("lora", model);
}
if (options.mode === "reference") {
    for (const image of images.slice(0, 6)) {
        form.append("ref_image", await utils.toBlob(image), "ref.png");
    }
    for (const video of videos.slice(0, 3)) {
        form.append("ref_video", await utils.toBlob(video), "ref.mp4");
    }
} else if (images.length) {
    form.append("image", await utils.toBlob(images[0]), "first.png");
    if (images[1]) {
        form.append("last_image", await utils.toBlob(images[1]), "last.png");
    }
    form.set("aspect_ratio", "image");
}
if (audios[0]) {
    form.append("audio", await utils.toBlob(audios[0]), "guide.wav");
}

const job = await call("post", "/api/jobs", form);
return { id: String(job.id) };`);

export const videoScript = {
    name: "MiniMax-H3 Studio 视频",
    description: "POST {Studio}/api/jobs\n本地 GPU；文生、首尾帧、全能参考、引导音频。",
    capability: "video" as const,
    source,
};
