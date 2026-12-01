import { scriptSource } from "./shared";

// 画布的音色名是 OpenAI 的名字，Studio 没有；填写朗读要求时按要求设计音色，否则用模型默认音色。
const source = scriptSource([
    "MiniMax-H3 Studio 配音：POST {Studio}/api/jobs（kind=speech），再轮询 /api/jobs/{id}。",
    "模型名填 qwen3_tts、voxcpm2 或 omnivoice；其他名称按 qwen3_tts。",
    "填写「朗读风格要求」时按要求设计音色（speech_mode=design），否则使用模型默认音色。",
    "Studio 始终返回 WAV；单条最长等待 1 小时。",
], String.raw`const {
    model,
    prompt,
    options,
    utils,
} = params;

const form = new FormData();
form.set("kind", "speech");
form.set("audio_model", ["qwen3_tts", "voxcpm2", "omnivoice"].includes(model) ? model : "qwen3_tts");
form.set("prompt", prompt);
if (options.instructions && options.instructions.trim()) {
    form.set("speech_mode", "design");
    form.set("instruction", options.instructions.trim());
}

const job = await call("post", "/api/jobs", form);
const done = await utils.poll(
    () => call("get", "/api/jobs/" + job.id),
    (state) => {
        if (state.status === "failed" || state.status === "canceled") {
            throw new Error(jobError(state));
        }
        return state.status === "done" && state.audio_url ? state : null;
    },
    {
        intervalMs: 2000,
        timeoutMs: 60 * 60 * 1000,
    },
);
return { url: studio + done.audio_url };`);

export const audioScript = {
    name: "MiniMax-H3 Studio 配音",
    description: "POST {Studio}/api/jobs\nQwen3-TTS / VoxCPM2 / OmniVoice。",
    capability: "audio" as const,
    source,
};
