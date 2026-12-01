import type { ApprovalCall, ApprovalRequest } from './types.js';

/** Calls waiting for approval in an AI SDK result, its content/messages, or useChat UI messages. */
export declare function approvalCalls(source: unknown): { id: string; tool: string; input: unknown }[];

export declare function answerFor(call: ApprovalCall): { approved: boolean; reason?: string };

/** A tool message with one tool-approval-response per call. */
export declare function approvalMessage(request: Pick<ApprovalRequest, 'calls'>): {
  role: 'tool';
  content: { type: 'tool-approval-response'; approvalId: string; approved: boolean; reason?: string }[];
};

/** Copies the decisions into useChat UI messages. */
export declare function applyToUIMessages<M extends { parts?: unknown[] }>(messages: M[], request: Pick<ApprovalRequest, 'calls'>): M[];

export interface HibiraApprovalOptions {
  /** The Hibira app the requests belong to. Defaults to HIBIRA_APP_ID. */
  appId?: string;
  /** A Hibira API token with read and write access. Defaults to HIBIRA_API_TOKEN. */
  token?: string;
  /** Defaults to https://hibira.io. */
  apiUrl?: string;
  /** Only these tools ask for approval; others run without asking. Default: every tool. */
  tools?: string[];
  title?: string | ((toolCall: { toolName: string; input: unknown }) => string);
  details?: string | ((toolCall: { toolName: string; input: unknown }) => string);
  /** Shown to the approver as who is asking. Default "AI SDK agent". */
  agent?: string;
  /** Approvals workspace members' emails or group slugs. */
  approvers?: string[];
  quorum?: number;
  /** How long the person has to answer. Default 10. */
  expiresInMinutes?: number;
  /** Called once the request exists, with its answer link. */
  onRequest?: (request: { id: string; url: string; toolCall: { toolName: string; input: unknown } }) => void | Promise<void>;
  fetch?: typeof fetch;
}

/** A `toolApproval` function that waits for a person's answer on Hibira Approvals. */
export declare function hibiraApproval(
  options?: HibiraApprovalOptions,
): (options: { toolCall: { toolName: string; input: unknown } }) => Promise<'not-applicable' | { type: 'approved' | 'denied'; reason?: string }>;
