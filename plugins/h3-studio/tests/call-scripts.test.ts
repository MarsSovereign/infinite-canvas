import assert from "node:assert/strict";
import { test } from "node:test";
import { audioScript } from "../src/call-scripts/audio";
import { imageScript } from "../src/call-scripts/image";
import { videoScript } from "../src/call-scripts/video";

// 直接运行脚本源码里的 main；Studio 的响应用固定样例，记录每次请求。
type Call = { method: string; url: string; headers: Record<string, string>; data?: unknown };

async function run(source: string, params: Record<string, unknown>, responses: unknown[]) {
    const calls: Call[] = [];
    const utils = {
        request: async (call: Call) => { calls.push(call); return responses.shift(); },
        toBlob: async (value: string) => new Blob([value], { type: "image/png" }),
        poll: async (request: () => Promise<unknown>, extract: (value: unknown) => unknown) => {
            for (;;) { const value = extract(await request()); if (value) return value; }
        },
    };
    const main = new Function(`${source}\nreturn main;`)() as (params: unknown) => Promise<unknown>;
    const result = await main({ baseUrl: "http://gpu:8190/", apiKey: "token", prompt: "镜头", images: [], videos: [], audios: [], options: {}, utils, ...params });
    return { result, calls };
}

const fields = (data: unknown) => [...(data as FormData).entries()].map(([key, value]) => [key, typeof value === "string" ? value : "file"]);

test("视频全能参考：参考图按顺序提交，模型名作为 Studio 模型选择", async () => {
    const { result, calls } = await run(videoScript.source, {
        model: "fasth3-omniref", images: ["a", "b"], audios: ["voice"],
        options: { mode: "reference", seconds: "20", resolution: "720p", ratio: "9:16" },
    }, [{ id: 7 }]);
    assert.deepEqual(result, { id: "7" });
    assert.equal(calls[0].url, "http://gpu:8190/api/jobs");
    assert.deepEqual(calls[0].headers, { Authorization: "Bearer token" });
    assert.deepEqual(fields(calls[0].data), [
        ["kind", "video"], ["prompt", "镜头"], ["duration", "15"], ["resolution", "768p"], ["aspect_ratio", "9:16"],
        ["lora", "fasth3-omniref"], ["ref_image", "file"], ["ref_image", "file"], ["audio", "file"],
    ]);
});

test("视频首尾帧：两张图作首帧和尾帧，h3 交给 Studio 选模型", async () => {
    const { calls } = await run(videoScript.source, { model: "h3", images: ["a", "b"], options: { mode: "frames", seconds: "5", resolution: "480p", ratio: "16:9" } }, [{ id: 1 }]);
    assert.deepEqual(fields(calls[0].data), [
        ["kind", "video"], ["prompt", "镜头"], ["duration", "5"], ["resolution", "544p"], ["aspect_ratio", "image"], ["image", "file"], ["last_image", "file"],
    ]);
});

test("视频查询：完成返回 Studio 文件地址，失败带回最后一行报错", async () => {
    const done = await run(videoScript.source, { taskId: "7" }, [{ status: "done", video_url: "/files/videos/x.mp4" }]);
    assert.equal(done.calls[0].url, "http://gpu:8190/api/jobs/7");
    assert.deepEqual(done.result, { status: "completed", result: { url: "http://gpu:8190/files/videos/x.mp4" } });
    const failed = await run(videoScript.source, { taskId: "7" }, [{ status: "failed", error: "Traceback\nCUDA out of memory" }]);
    assert.deepEqual(failed.result, { status: "failed", message: "CUDA out of memory" });
    assert.deepEqual((await run(videoScript.source, { taskId: "7" }, [{ status: "running" }])).result, { status: "pending" });
});

test("图片：每张一个任务，有参考图时编辑并沿用图片比例", async () => {
    const { result, calls } = await run(imageScript.source, { model: "flux-klein-4b", images: ["ref"], options: { count: 2, ratio: "16:9" } }, [
        { id: 1 }, { id: 2 }, { status: "done", picture_url: "/files/pictures/1.png" }, { status: "running" }, { status: "done", picture_url: "/files/pictures/2.png" },
    ]);
    assert.deepEqual(result, ["http://gpu:8190/files/pictures/1.png", "http://gpu:8190/files/pictures/2.png"]);
    assert.deepEqual(fields(calls[0].data), [["kind", "image"], ["image_model", "flux-klein-4b"], ["prompt", "镜头"], ["aspect_ratio", "image"], ["ref_image", "file"]]);
});

test("配音：朗读要求作为音色设计", async () => {
    const { result, calls } = await run(audioScript.source, { model: "voxcpm2", options: { instructions: " 温柔的女声 " } }, [{ id: 3 }, { status: "done", audio_url: "/files/audio/3.wav" }]);
    assert.deepEqual(result, { url: "http://gpu:8190/files/audio/3.wav" });
    assert.deepEqual(fields(calls[0].data), [["kind", "speech"], ["audio_model", "voxcpm2"], ["prompt", "镜头"], ["speech_mode", "design"], ["instruction", "温柔的女声"]]);
});
