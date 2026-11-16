import * as x2 from "x2sdk/gen/x2_gen";
import type { Client } from "x2sdk/lib_x2cli/client";

export class DisconnectedError extends Error {}

export function createPath(client: Client, path: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = client.requestId();
    const label = `path ${path} -create`;
    const stop = client.on((event) => {
      if (event.kind === "gwmsg") {
        const view = new DataView(event.msg.buffer, event.msg.byteOffset, event.msg.byteLength);
        if (view.getUint32(0, true) !== x2.x2_Msgtype.GUEndRequestMsg) return;
        const answer = x2.GUEndRequestMsg_Decode(view, 0);
        if (answer.request_id.value !== request.value) return;
        stop();
        if (answer.retcode === 0) resolve();
        else reject(new Error(`${label}: ${answer.text}`));
      } else if (event.kind === "gwerror" && event.rid === request.value) {
        stop();
        reject(new Error(`${label}: ${event.text}`));
      } else if (event.kind === "disconnected") {
        stop();
        reject(new DisconnectedError(label));
      } else if (event.kind === "ended") {
        stop();
        reject(new Error(`${label}: client ended`));
      }
    });
    const command = new x2.UGCmdMsg(request, undefined, `${label} -p`);
    const buffer = new Uint8Array(256 + 3 * path.length);
    const refusal = client.send(buffer.subarray(0, x2.UGCmdMsg_Encode(new DataView(buffer.buffer), 0, command)));
    if (refusal) {
      stop();
      reject(new Error(`${label}: refused, why ${refusal.why}`));
    }
  });
}
