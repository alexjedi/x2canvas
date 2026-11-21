declare module "x2sdk/gen/x2_gen" {
  export class ProcId {}
  export class RequestId {
    proc_id: ProcId;
    value: bigint;
  }
  export class UGCmdMsg {
    constructor(request_id?: RequestId, target_proc?: ProcId, payload?: string);
  }
  export class GUEndRequestMsg {
    request_id: RequestId;
    retcode: number;
    text: string;
  }
  export class GUCmdOutputMsg {
    request_id: RequestId;
    text: string;
  }
  export function GUCmdOutputMsg_Decode(view: DataView, offset: number): GUCmdOutputMsg;
  export function UGCmdMsg_Encode(view: DataView, offset: number, parent: UGCmdMsg): number;
  export function GUEndRequestMsg_Decode(view: DataView, offset: number): GUEndRequestMsg;
  export const x2_Msgtype: { readonly GUEndRequestMsg: number; readonly GUCmdOutputMsg: number };
}

declare module "x2sdk/lib_x2cli/client" {
  import type { RequestId } from "x2sdk/gen/x2_gen";

  export interface Refusal {
    why: number;
    seq: bigint;
  }

  export interface Message {
    payload: Uint8Array;
    pos: bigint;
    carrier: { seq_time_ns: bigint };
  }

  export interface RecordsEvent {
    kind: "records";
    rid: bigint | null;
  }

  export type ClientEvent =
    | { kind: "authok"; user: string }
    | { kind: "opened"; rid: bigint | null; sid: bigint; eof: bigint; reopen: boolean }
    | RecordsEvent
    | { kind: "fetchend"; rid: bigint | null; text: string }
    | { kind: "gwerror"; rid: bigint | null; text: string }
    | { kind: "gwmsg"; msg: Uint8Array }
    | { kind: "disconnected"; error: string }
    | { kind: "unreachable"; error: string }
    | { kind: "ended"; reason: number };

  export interface ClientOptions {
    gw: string | string[];
    token?: string;
    hb?: boolean;
  }

  export class Client {
    constructor(options: ClientOptions);
    start(): void;
    leave(): void;
    on(listener: (event: ClientEvent) => void): () => void;
    read(sid: bigint, beg: bigint, end: bigint): bigint | Refusal;
    send(frame: Uint8Array): Refusal | undefined;
    requestId(): RequestId;
  }

  export const TAIL: bigint;
  export function MessagesOf(event: RecordsEvent, sid: bigint): Message[];
  export function RawText(record: Uint8Array): string | null;
  export function RawRecord(text: string): Uint8Array;
  export function RawRecordBytes(bytes: Uint8Array): Uint8Array;
}

declare module "x2sdk/lib_x2cli/writer" {
  import type { Client } from "x2sdk/lib_x2cli/client";

  export class ReopenedError extends Error {
    eof: bigint;
  }

  export class Writer {
    readonly sid: bigint;
    readonly next: bigint;
    publish(records: Uint8Array[]): Promise<void>;
    close(): void;
  }

  export function openWriter(client: Client, name: string, mode?: "lane" | "append"): Promise<Writer>;
}
