import * as x2 from "x2sdk/gen/x2_gen";
import type { Client } from "x2sdk/lib_x2cli/client";

export class DisconnectedError extends Error {}

export function gatewayUrl(configured: string): string {
  if (configured.includes("://")) return configured;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/.well-known/x2`;
}

export function runCommand(client: Client, text: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = client.requestId();
    let output = "";
    const stop = client.on((event) => {
      if (event.kind === "gwmsg") {
        const view = new DataView(event.msg.buffer, event.msg.byteOffset, event.msg.byteLength);
        const type = view.getUint32(0, true);
        if (type === x2.x2_Msgtype.GUCmdOutputMsg) {
          const part = x2.GUCmdOutputMsg_Decode(view, 0);
          if (part.request_id.value === request.value) output += part.text;
          return;
        }
        if (type !== x2.x2_Msgtype.GUEndRequestMsg) return;
        const answer = x2.GUEndRequestMsg_Decode(view, 0);
        if (answer.request_id.value !== request.value) return;
        stop();
        if (answer.retcode === 0) resolve(output);
        else reject(new Error(`${text}: ${answer.text}`));
      } else if (event.kind === "gwerror" && event.rid === request.value) {
        stop();
        reject(new Error(`${text}: ${event.text}`));
      } else if (event.kind === "disconnected") {
        stop();
        reject(new DisconnectedError(text));
      } else if (event.kind === "ended") {
        stop();
        reject(new Error(`${text}: client ended`));
      }
    });
    const command = new x2.UGCmdMsg(request, undefined, text);
    const buffer = new Uint8Array(256 + 3 * text.length);
    const refusal = client.send(buffer.subarray(0, x2.UGCmdMsg_Encode(new DataView(buffer.buffer), 0, command)));
    if (refusal) {
      stop();
      reject(new Error(`${text}: refused, why ${refusal.why}`));
    }
  });
}

export const createPath = (client: Client, path: string): Promise<void> => runCommand(client, `path ${path} -create -p`).then(() => undefined);
