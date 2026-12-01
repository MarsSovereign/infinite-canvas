import { scriptSource } from "./shared";

// 每张图片是一个独立的 Studio 任务；Studio 只有一张 GPU 按顺序排队，所以等待上限按排队时间放宽。
const source = scriptSource([
    "MiniMax-H3 Studio 图片：每张图 POST {Studio}/api/jobs（kind=image），再轮询 /api/jobs/{id}。",
    "模型名填 qwen-image-21-turbo、flux-klein-4b 或 moss（moss 只能文生图）；其他名称按 qwen-image-21-turbo。",
    "有参考图时前 4 张作为 ref_image 编辑，画面沿用第 1 张图的比例。",
    "Studio 单卡排队，单张最长等待 1 小时。",
], String.raw`const {
    model,
    prompt,
    images,
    options,
    utils,
} = params;

const imageModel = ["qwen-image-21-turbo", "flux-klein-4b", "moss"].includes(model) ? model : "qwen-image-21-turbo";
const refs = [];
for (const image of images.slice(0, 4)) {
    refs.push(await utils.toBlob(image));
}

const jobs = [];
for (let index = 0; index < Math.max(1, Number(options.count) || 1); index += 1) {
    const form = new FormData();
    form.set("kind", "image");
    form.set("image_model", imageModel);
    form.set("prompt", prompt);
    form.set("aspect_ratio", refs.length ? "image" : snapRatio(options.ratio || options.size, "1:1"));
    for (const blob of refs) {
        form.append("ref_image", blob, "ref.png");
    }
    jobs.push(await call("post", "/api/jobs", form));
}

const urls = [];
for (const job of jobs) {
    const done = await utils.poll(
        () => call("get", "/api/jobs/" + job.id),
        (state) => {
            if (state.status === "failed" || state.status === "canceled") {
                throw new Error(jobError(state));
            }
            return state.status === "done" && state.picture_url ? state : null;
        },
        {
            intervalMs: 2000,
            timeoutMs: 60 * 60 * 1000,
        },
    );
    urls.push(studio + done.picture_url);
}
return urls;`);

export const imageScript = {
    name: "MiniMax-H3 Studio 图片",
    description: "POST {Studio}/api/jobs\nQwen Image 2.1 / FLUX.2 Klein / MOSS；有参考图时编辑。",
    capability: "image" as const,
    source,
};
