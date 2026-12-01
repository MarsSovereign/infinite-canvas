import { contribute, definePlugin } from "@infinite-canvas/plugin-sdk";
import { agentTools, commands, nodes, nodeTools } from "@infinite-canvas/plugin-sdk/builtin";
import { importCommand, importStoryboard, readCommand, readStoryboard } from "./commands/storyboard";
import { accept, editShot, generate, reject } from "./nodeTools/shot";
import { card } from "./nodes/card";
import { shot } from "./nodes/shot";
import { timeline } from "./nodes/timeline";
import { setup } from "./setup";
import { importTool, readTool } from "./tools/storyboard";

export default definePlugin({
    setup,
    contributions: [
        contribute(nodes, { id: shot.type, value: shot }),
        contribute(nodes, { id: card.type, value: card }),
        contribute(nodes, { id: timeline.type, value: timeline }),
        contribute(nodeTools, { id: "film:edit", value: editShot }),
        contribute(nodeTools, { id: "film:generate", value: generate }),
        contribute(nodeTools, { id: "film:accept", value: accept }),
        contribute(nodeTools, { id: "film:reject", value: reject }),
        contribute(commands, { id: importStoryboard.id, value: importCommand }),
        contribute(commands, { id: readStoryboard.id, value: readCommand }),
        contribute(agentTools, { id: importStoryboard.id, value: importTool }),
        contribute(agentTools, { id: readStoryboard.id, value: readTool }),
    ],
});
