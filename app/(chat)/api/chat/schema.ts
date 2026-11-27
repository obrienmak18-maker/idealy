import { z } from "zod";

const textPartSchema = z.object({
  text: z.string().min(1).max(20_000),
  type: z.enum(["text"]),
});

const filePartSchema = z.object({
  filename: z.string().min(1).max(255).optional(),
  mediaType: z.string().min(1).max(160),
  type: z.enum(["file"]),
  url: z.url().refine((value) => new URL(value).protocol === "https:", {
    message: "File URLs must use HTTPS.",
  }),
});

const partSchema = z.union([textPartSchema, filePartSchema]);

const userMessageSchema = z.object({
  id: z.uuid(),
  parts: z.array(partSchema).min(1).max(8),
  role: z.enum(["user"]),
});

const toolApprovalMessageSchema = z.object({
  id: z.string(),
  parts: z.array(z.record(z.string(), z.unknown())).max(64),
  role: z.enum(["user", "assistant"]),
});

export const postRequestBodySchema = z.object({
  id: z.uuid(),
  editTarget: z.object({
    content: z.string().max(20_000),
    createdAt: z.number().int().nonnegative(),
    id: z.string().min(1).max(120),
  }).optional(),
  message: userMessageSchema.optional(),
  messages: z.array(toolApprovalMessageSchema).max(30).optional(),
  selectedChatModel: z.string().min(1).max(160),
  selectedVisibilityType: z.enum(["public", "private"]),
  idealyMode: z.enum(["auto", "chat", "produce"]).optional(),
  selectedWay: z.string().optional(),
  selectedTone: z.string().optional(),
  selectedLanguage: z.string().optional(),
  selectedUserName: z.string().optional(),
  agents: z.array(z.string().min(1).max(80)).max(10).optional(),
  connectors: z.array(z.string().min(1).max(80)).max(20).optional(),
});

export type PostRequestBody = z.infer<typeof postRequestBodySchema>;
