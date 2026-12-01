import { contribute, definePlugin } from "@infinite-canvas/plugin-sdk";
import { callScripts } from "@infinite-canvas/plugin-sdk/builtin";
import { audioScript } from "./call-scripts/audio";
import { imageScript } from "./call-scripts/image";
import { videoScript } from "./call-scripts/video";

export default definePlugin({
    contributions: [
        contribute(callScripts, { id: "h3-studio:video", value: videoScript }),
        contribute(callScripts, { id: "h3-studio:image", value: imageScript }),
        contribute(callScripts, { id: "h3-studio:audio", value: audioScript }),
    ],
});
