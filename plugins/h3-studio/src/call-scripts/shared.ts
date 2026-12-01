// 三个调用脚本共用的源码片段：Studio 地址、带令牌的请求和失败信息。
// 渠道「服务地址」填 Studio 地址（如 http://gpu-host:8190），API Key 填 Studio 的 H3_API_TOKEN；
// Studio 未设置令牌时可以随便填一段文字。纯 Web 使用时 Studio 需在 H3_CORS_ORIGINS 中允许画布地址。
export const studioPrelude = String.raw`const studio = params.baseUrl.replace(/\/+$/, "").replace(/\/v1$/, "");
const headers = {
    Authorization: "Bearer " + params.apiKey,
};

async function call(method, path, data) {
    return params.utils.request({
        method,
        url: studio + path,
        headers,
        data,
    });
}

function jobError(state) {
    if (state.error) {
        const lines = String(state.error)
            .split("\n")
            .filter(Boolean);
        return lines[lines.length - 1];
    }
    return "Studio 任务" + (state.status === "canceled" ? "已取消" : "失败");
}

function snapRatio(value, fallback) {
    const ratios = {
        "16:9": 16 / 9,
        "9:16": 9 / 16,
        "4:3": 4 / 3,
        "3:4": 3 / 4,
        "1:1": 1,
    };
    const match = String(value || "").match(/^(\d+(?:\.\d+)?)\s*[:x]\s*(\d+(?:\.\d+)?)$/);
    if (!match) {
        return fallback;
    }
    const target = Number(match[1]) / Number(match[2]);
    let best = fallback;
    for (const key of Object.keys(ratios)) {
        if (Math.abs(Math.log(ratios[key] / target)) < Math.abs(Math.log(ratios[best] / target))) {
            best = key;
        }
    }
    return best;
}`;

export function scriptSource(doc: string[], body: string) {
    const comment = ["/**", ...doc.map((line) => ` * ${line}`), " */"].join("\n");
    const indent = (text: string) => text.split("\n").map((line) => (line ? `    ${line}` : "")).join("\n");
    return `${comment}\nasync function main(params) {\n${indent(studioPrelude)}\n\n${indent(body)}\n}`;
}
